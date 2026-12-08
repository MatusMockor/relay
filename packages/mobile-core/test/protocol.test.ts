import { describe, expect, it } from 'vitest';
import { FromCoreSchema } from '../src/protocol/from-core';
import {
  ATTACHMENT_OPEN_LIMIT_BYTES,
  ATTACHMENT_OPEN_SOURCE_LIMIT_BYTES,
  AttachmentFileRequestSchema,
  AttachmentFileResultSchema,
  MailPaletteSchema,
} from '../src/protocol/mobile-request';
import { DocumentNameSchema, PlatformCallSchema } from '../src/protocol/platform-call';
import { readFromCore } from '../src/protocol/read-from-core';
import { readToCore } from '../src/protocol/read-to-core';
import { ToCoreSchema } from '../src/protocol/to-core';

const failure = { code: 'internal', message: 'Zlyhanie' } as const;

const platformCalls = [
  { type: 'secrets.get', key: 'credentials/1' },
  { type: 'secrets.set', key: 'credentials/1', value: 'tajné' },
  { type: 'secrets.delete', key: 'credentials/1' },
  { type: 'secrets.replace', key: 'credentials/1', expected: 'staré', next: 'nové' },
  { type: 'document.read', name: 'device-settings' },
  { type: 'document.write', name: 'device-settings', value: { offlineWindow: '3m' } },
  { type: 'url.open', url: 'https://example.com/' },
  {
    type: 'oauth.browse',
    flightId: 'let-1',
    url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x',
    redirectUri: 'com.googleusercontent.apps.1-a:/oauth2redirect',
    ephemeral: false,
  },
  { type: 'oauth.dismiss', flightId: 'let-1' },
  {
    type: 'oauth.token',
    grant: {
      grant: 'authorization_code',
      code: 'kod',
      codeVerifier: 'v'.repeat(43),
      redirectUri: 'com.googleusercontent.apps.1-a:/oauth2redirect',
    },
  },
  { type: 'oauth.token', grant: { grant: 'refresh_token', refreshToken: 'obnova' } },
];

const pageRequest = {
  kind: 'mail.page',
  messageId: 'm-1',
  allowRemote: false,
  palette: {
    scheme: 'dark',
    background: '#0b0d12',
    text: '#f1f3f8',
    link: '#8ea2ff',
    muted: '#9096a6',
    line: '#252b39',
  },
  inlineParts: [{ attachmentId: 'a-1', contentId: 'logo@relay', contentType: 'image/png' }],
};

const toCoreMessages = [
  { type: 'invoke', id: 1, envelope: { channel: 'local.accounts.list', input: undefined } },
  { type: 'mobile.invoke', id: 5, request: pageRequest },
  { type: 'stream.start', envelope: { streamId: 's-1', channel: 'local.events', input: null } },
  { type: 'stream.cancel', envelope: { streamId: 's-1' } },
  { type: 'platform.result', id: 2, result: { ok: true, value: { nested: [1, 'a'] } } },
  { type: 'platform.result', id: 3, result: { ok: false, error: failure } },
  { type: 'power', event: 'suspend' },
  { type: 'power', event: 'resume' },
  { type: 'socket', message: { kind: 'data', socketId: 4, base64: 'AP8Q' } },
  { type: 'shutdown' },
];

const fromCoreMessages = [
  { type: 'ready' },
  { type: 'boot.failed', error: failure },
  { type: 'invoke.result', id: 1, result: { ok: true, data: [] } },
  { type: 'invoke.result', id: 2, result: { ok: false, error: failure } },
  {
    type: 'mobile.result',
    id: 3,
    result: {
      ok: true,
      data: {
        status: 'ready',
        page: '<!doctype html>',
        remote: true,
        skippedImages: 1,
        incomplete: true,
        textBody: null,
      },
    },
  },
  { type: 'mobile.result', id: 4, result: { ok: true, data: { status: 'gone' } } },
  { type: 'mobile.result', id: 5, result: { ok: false, error: failure } },
  { type: 'stream.message', message: { streamId: 's-1', kind: 'event', event: { a: 1 } } },
  { type: 'stream.message', message: { streamId: 's-1', kind: 'end' } },
  { type: 'stream.message', message: { streamId: 's-1', kind: 'error', error: failure } },
  ...platformCalls.map((call, index) => ({ type: 'platform.call', id: index, call })),
  { type: 'log', level: 'warn', line: 'Pomalá fronta' },
  { type: 'socket', message: { kind: 'close', socketId: 4 } },
  { type: 'closed' },
];

describe('core protocol', () => {
  it('logs only a known message type when it drops a malformed message', () => {
    expect(readFromCore({ type: 'tajne-heslo-123' })).toEqual({
      kind: 'malformed',
      line: 'Dropped a malformed message from the core (unknown type)',
    });
    expect(readFromCore({ type: 'log', level: 'loud', line: 'x' })).toEqual({
      kind: 'malformed',
      line: 'Dropped a malformed message from the core (type "log")',
    });
    expect(readToCore({ type: 'tajne-heslo-123' })).toEqual({
      kind: 'reply',
      reply: {
        type: 'log',
        level: 'warn',
        line: 'Dropped a malformed message to the core (unknown type)',
      },
    });
    expect(readToCore({ type: 'power', event: 'reboot' })).toMatchObject({
      reply: { line: 'Dropped a malformed message to the core (type "power")' },
    });
  });

  it('refuses attachment results whose folder or file name is not one plain segment', () => {
    const result = (relativePath: string, filename = 'zmluva.pdf') =>
      AttachmentFileResultSchema.safeParse({
        status: 'written',
        relativePath,
        filename,
        contentType: 'application/pdf',
        size: 10,
      }).success;

    expect(result('open-nonce-1/zmluva.pdf')).toBe(true);
    expect(result('open-nonce-1/.zmluva')).toBe(true);
    expect(
      [
        'open-nonce-1/.',
        'open-nonce-1/..',
        'open-nonce-1/zml\u0000uva.pdf',
        'open-nonce-1/a/b',
        '../zmluva.pdf',
        'open-nonce-1',
      ].map((path) => result(path)),
    ).toEqual([false, false, false, false, false, false]);
    expect(
      ['.', '..', 'zml\u0000uva.pdf', 'a/b.pdf', 'a\\b.pdf'].map((name) =>
        result('open-nonce-1/zmluva.pdf', name),
      ),
    ).toEqual([false, false, false, false, false]);
  });

  it('carries the refusing limit and its scope in a too-large attachment result', () => {
    const tooLarge = (fields: object) =>
      AttachmentFileResultSchema.safeParse({ status: 'too_large', ...fields }).success;
    const content = (limitBytes: number) => tooLarge({ limitBytes, scope: 'content' });
    const source = (limitBytes: number) => tooLarge({ limitBytes, scope: 'source' });

    expect(source(6_528_576)).toBe(true);
    expect(source(ATTACHMENT_OPEN_SOURCE_LIMIT_BYTES)).toBe(true);
    expect(content(ATTACHMENT_OPEN_LIMIT_BYTES)).toBe(true);
    expect([0, 1.5, ATTACHMENT_OPEN_LIMIT_BYTES + 1].map(content)).toEqual([false, false, false]);
    expect([0, ATTACHMENT_OPEN_SOURCE_LIMIT_BYTES + 1].map(source)).toEqual([false, false]);
    expect(
      [{}, { scope: 'message' }, { scope: null }].map((scope) =>
        tooLarge({ limitBytes: 4_000_000, ...scope }),
      ),
    ).toEqual([false, false, false]);
  });

  it('refuses an attachment request over the open limit', () => {
    const request = (maxBytes: number) =>
      AttachmentFileRequestSchema.safeParse({
        kind: 'attachment.file',
        attachmentId: 'att_1',
        maxBytes,
        folder: 'open-nonce-1',
      }).success;

    expect(request(ATTACHMENT_OPEN_LIMIT_BYTES)).toBe(true);
    expect(request(ATTACHMENT_OPEN_LIMIT_BYTES + 1)).toBe(false);
  });

  it.each(toCoreMessages)('round-trips $type to the core', (message) => {
    expect(ToCoreSchema.parse(structuredClone(message))).toEqual(message);
  });

  it.each(fromCoreMessages)('round-trips $type from the core', (message) => {
    expect(FromCoreSchema.parse(structuredClone(message))).toEqual(message);
  });

  it.each(platformCalls)('round-trips the $type platform call', (call) => {
    expect(PlatformCallSchema.parse(structuredClone(call))).toEqual(call);
  });

  it('rejects unknown message types', () => {
    expect(ToCoreSchema.safeParse({ type: 'nope' }).success).toBe(false);
    expect(FromCoreSchema.safeParse({ type: 'nope' }).success).toBe(false);
    expect(PlatformCallSchema.safeParse({ type: 'nope' }).success).toBe(false);
    expect(ToCoreSchema.safeParse('garbage').success).toBe(false);
  });

  it('rejects unknown document names', () => {
    expect(DocumentNameSchema.safeParse('keychain').success).toBe(false);
  });

  it('reads a malformed platform result with a valid id for the core to settle', () => {
    expect(readToCore({ type: 'platform.result', id: 4, result: { ok: 'maybe' } })).toEqual({
      kind: 'malformed-platform-result',
      id: 4,
    });
  });

  it('answers a malformed stream start with a recoverable stream id on that stream', () => {
    expect(
      readToCore({ type: 'stream.start', envelope: { streamId: 's-1', channel: '' } }),
    ).toEqual({
      kind: 'reply',
      reply: {
        type: 'stream.message',
        message: {
          streamId: 's-1',
          kind: 'error',
          error: { code: 'validation_failed', message: 'Malformed core request' },
        },
      },
    });
  });

  it('answers a malformed mobile request with validation_failed on its id', () => {
    const tooManyParts = Array.from({ length: 51 }, () => pageRequest.inlineParts[0]);

    expect(
      readToCore({
        type: 'mobile.invoke',
        id: 6,
        request: { ...pageRequest, inlineParts: tooManyParts },
      }),
    ).toEqual({
      kind: 'reply',
      reply: {
        type: 'mobile.result',
        id: 6,
        result: {
          ok: false,
          error: { code: 'validation_failed', message: 'Malformed core request' },
        },
      },
    });
  });

  it('reads a malformed mobile result with a valid id for the app to settle', () => {
    expect(readFromCore({ type: 'mobile.result', id: 7, result: { ok: 'maybe' } })).toEqual({
      kind: 'malformed-result',
      id: 7,
    });
  });

  it('leaves the data of a mobile result to the check against its request kind', () => {
    const message = {
      type: 'mobile.result',
      id: 7,
      result: { ok: true, data: { status: 'ready' } },
    };

    expect(readFromCore(message)).toEqual({ kind: 'message', message });
  });

  it.each([
    'red;}body{background:url(https://x.example/p.gif)',
    'url(https://x.example/p.gif)',
    'rgb(1, 2, 3);color:red',
    'var(--accent)',
    '#12345',
    'expression(alert(1))',
  ])('rejects the palette color %s', (color) => {
    const palette = { ...pageRequest.palette, text: color };

    expect(MailPaletteSchema.safeParse(palette).success).toBe(false);
  });

  it.each([
    '#abc',
    '#0008',
    '#0b0d12',
    '#0b0d12cc',
    'rgb(1, 2, 3)',
    'rgba(1, 2, 3, 0.5)',
    'hsl(220 30% 10%)',
    'transparent',
  ])('accepts the palette color %s', (color) => {
    const palette = { ...pageRequest.palette, text: color };

    expect(MailPaletteSchema.safeParse(palette).success).toBe(true);
  });
});
