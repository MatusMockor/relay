import { MessageIdSchema } from '@relay/shared/domain';
import { describe, expect, it, vi } from 'vitest';
import type { MailPageRequest } from '../src/protocol/mobile-request';
import { startCoreHostHarness } from './support/core-host-harness';
import { expungeFromInbox } from './support/greenmail-expunge';
import { NATIVE_DARK_PALETTE, pageRequest, readyPage } from './support/mail-page-fixture';
import { mailPageSuite } from './support/mail-page-suite';

const OLD_DATE = new Date('2024-01-15T10:00:00.000Z');

const directive = (page: string, name: string): string => {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page)?.[1] ?? '';
  return csp.split('; ').find((entry) => entry.startsWith(`${name} `)) ?? '';
};

describe('mail.page against GreenMail', () => {
  const suite = mailPageSuite();

  it('builds a blocked page until remote images are allowed', async () => {
    const fixture = await suite.start();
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

  it('returns empty with the text for a plain text message', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({ subject: 'Pozdrav', text: 'Ahoj' });

    expect(await fixture.page(pageRequest(message))).toEqual({
      ok: true,
      data: { status: 'empty', textBody: 'Ahoj' },
    });
  });

  it('returns too_large for an oversized body synced from its summary', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Obrovská správa',
      text: 'Textová verzia',
      html: `<p>${'a'.repeat(5_000_001)}</p>`,
    });

    expect(message.bodyState).toBe('remote');
    expect(await fixture.page(pageRequest(message))).toEqual({
      ok: true,
      data: { status: 'too_large' },
    });
  });

  it('passes offline and gone through', async () => {
    const fixture = await suite.start();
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
    suite.track(() => harness.close());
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
    suite.track(() => harness.close());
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
