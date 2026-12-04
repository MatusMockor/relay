import { describe, expect, it } from 'vitest';
import { FromCoreSchema } from '../src/protocol/from-core';
import { DocumentNameSchema, PlatformCallSchema } from '../src/protocol/platform-call';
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
];

const toCoreMessages = [
  { type: 'invoke', id: 1, envelope: { channel: 'local.accounts.list', input: undefined } },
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
  { type: 'stream.message', message: { streamId: 's-1', kind: 'event', event: { a: 1 } } },
  { type: 'stream.message', message: { streamId: 's-1', kind: 'end' } },
  { type: 'stream.message', message: { streamId: 's-1', kind: 'error', error: failure } },
  ...platformCalls.map((call, index) => ({ type: 'platform.call', id: index, call })),
  { type: 'log', level: 'warn', line: 'Pomalá fronta' },
  { type: 'socket', message: { kind: 'close', socketId: 4 } },
  { type: 'closed' },
];

describe('core protocol', () => {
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
});
