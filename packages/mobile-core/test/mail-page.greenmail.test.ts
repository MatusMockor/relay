import { installMailDom } from '@relay/client/mail-dom';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { MessageIdSchema } from '@relay/shared/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MailPageRequest } from '../src/protocol/mobile-request';
import { expungeFromInbox } from './support/greenmail-expunge';
import {
  type MailPageFixture,
  NATIVE_DARK_PALETTE,
  pageRequest,
  readyPage,
  startMailPageFixture,
} from './support/mail-page-fixture';
import { startCoreHostHarness } from './support/core-host-harness';

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PNG = Buffer.from(PNG_BASE64, 'base64');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>';
const OLD_DATE = new Date('2024-01-15T10:00:00.000Z');

const directive = (page: string, name: string): string => {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page)?.[1] ?? '';
  return csp.split('; ').find((entry) => entry.startsWith(`${name} `)) ?? '';
};

const logoPart = {
  filename: 'logo.png',
  content: PNG,
  cid: 'logo@relay',
  contentType: 'image/png',
};

describe('mail.page against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
    vi.unstubAllGlobals();
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (): Promise<MailPageFixture> => {
    const fixture = await startMailPageFixture();
    cleanups.push(() => fixture.close());
    return fixture;
  };

  it('builds a blocked page until remote images are allowed', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Novinky',
      text: 'Novinky',
      html: [
        '<style>@font-face{font-family:Brand;src:url(https://fonts.example/brand.woff2)}</style>',
        '<p style="font-family:Brand">Novinky tohto týždňa</p>',
        '<img src="https://tracker.example/p.gif" width="1" height="1" alt="">',
      ].join(''),
    });

    const blocked = await fixture.page(pageRequest(message));
    const allowed = await fixture.page(pageRequest(message, true));

    expect(blocked).toMatchObject({ ok: true, data: { status: 'ready', remote: true } });
    expect(directive(readyPage(blocked), 'img-src')).toBe('img-src data: cid:');
    expect(readyPage(blocked)).not.toContain('src="https://tracker.example');
    expect(allowed).toMatchObject({ ok: true, data: { status: 'ready', remote: true } });
    expect(directive(readyPage(allowed), 'img-src')).toBe('img-src data: cid: https: http:');
    expect(directive(readyPage(allowed), 'font-src')).toBe('font-src data:');
    expect(directive(readyPage(allowed), 'script-src')).toBe("script-src 'none'");
  });

  it('inlines cid images from the message', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Logo',
      text: 'Logo',
      html: '<p>Naše logo</p><img src="cid:logo@relay" alt="logo">',
      attachments: [logoPart],
    });
    const request = pageRequest(message);

    const result = await fixture.page(request);

    expect(request.inlineParts).toHaveLength(1);
    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 0 } });
    expect(readyPage(result)).toContain(`data:image/png;base64,${PNG_BASE64}`);
  });

  it('skips an svg cid image and a missing part', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Obrázky',
      text: 'Obrázky',
      html: [
        '<img src="cid:logo@relay" alt="logo">',
        '<img src="cid:vector@relay" alt="vector">',
        '<img src="cid:missing@relay" alt="missing">',
      ].join(''),
      attachments: [
        logoPart,
        { filename: 'vector.svg', content: SVG, cid: 'vector@relay', contentType: 'image/svg+xml' },
      ],
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 2 } });
    expect(readyPage(result)).toContain('data:image/png;base64,');
    expect(readyPage(result)).not.toContain('data:image/svg+xml;base64');
  });

  it('skips a cid part whose payload exceeds its advertised size', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Veľký obrázok',
      text: 'Veľký obrázok',
      html: '<p>Fotka</p><img src="cid:big@relay" alt="big">',
      attachments: [
        {
          filename: 'big.png',
          content: Buffer.alloc(3_000_000, 7),
          cid: 'big@relay',
          contentType: 'image/png',
        },
      ],
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 1 } });
    expect(readyPage(result)).not.toContain('data:image/png');
  });

  it('keeps the page when a cid part cannot be read while offline', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Logo bez siete',
      text: 'Logo bez siete',
      html: '<p>Naše logo</p><img src="cid:logo@relay" alt="logo">',
      attachments: [logoPart],
    });
    await fixture.makeServerUnreachable();

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 1 } });
  });

  it('returns empty with the text for a plain text message', async () => {
    const fixture = await start();
    const message = await fixture.receive({ subject: 'Pozdrav', text: 'Ahoj' });

    expect(await fixture.page(pageRequest(message))).toEqual({
      ok: true,
      data: { status: 'empty', textBody: 'Ahoj' },
    });
  });

  it('returns failed for an oversized body', async () => {
    const fixture = await start();
    const message = await fixture.receive({
      subject: 'Obrovská správa',
      text: 'Textová verzia',
      html: `<p>${'a'.repeat(5_000_001)}</p>`,
    });

    expect(await fixture.page(pageRequest(message))).toEqual({
      ok: true,
      data: { status: 'failed', textBody: 'Textová verzia' },
    });
  });

  it('passes offline and gone through', async () => {
    const fixture = await start();
    const kept = await fixture.receive({ subject: 'Stará', text: 'Stará', date: OLD_DATE });
    const deleted = await fixture.receive({ subject: 'Zmazaná', text: 'Zmazaná', date: OLD_DATE });
    fixture.harness.connection.postPower('suspend');
    await vi.waitFor(() => {
      expect(fixture.harness.logs.some((line) => line.includes('Pausing background work'))).toBe(
        true,
      );
    });
    await fixture.makeBodiesRemote();
    await expungeFromInbox(fixture.mailbox, 'Zmazaná');

    const restoreServer = await fixture.makeServerUnreachable();
    const offline = await fixture.page(pageRequest(kept));
    await restoreServer();
    const gone = await fixture.page(pageRequest(deleted));

    expect(gone).toEqual({ ok: true, data: { status: 'gone' } });
    expect(offline).toEqual({ ok: true, data: { status: 'offline' } });
  });

  it('returns failed for an unknown message', async () => {
    const harness = startCoreHostHarness();
    cleanups.push(() => harness.close());
    await harness.connection.ready;
    const request: MailPageRequest = {
      kind: 'mail.page',
      messageId: MessageIdSchema.parse('unknown-message'),
      allowRemote: false,
      palette: NATIVE_DARK_PALETTE,
      inlineParts: [],
    };

    expect(await harness.connection.request(request)).toEqual({
      ok: true,
      data: { status: 'failed', textBody: null },
    });
  });

  it('answers a malformed mobile request with validation_failed', async () => {
    const harness = startCoreHostHarness();
    cleanups.push(() => harness.close());
    await harness.connection.ready;
    const malformed = { kind: 'mail.page', messageId: '../etc', allowRemote: 'yes' };

    const result = await harness.connection.request(malformed as unknown as MailPageRequest);
    const accounts = await harness.connection.bridge.invoke('local.accounts.list');

    expect(result).toEqual({
      ok: false,
      error: { code: 'validation_failed', message: 'Malformed core request' },
    });
    expect(accounts).toEqual({ ok: true, data: [] });
  });
});
