import { MemorySecretStore } from '@relay/local-runtime/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInProcessChannelPair } from '../src/channel/in-process-channel';
import type { ToCore } from '../src/protocol/to-core';
import { connectCore } from '../src/rn/connect-core';
import { createTestPlatform, type TestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';

class LockedSecretStore extends MemorySecretStore {
  override replace(): Promise<boolean> {
    return Promise.reject(new Error('Keychain is locked'));
  }
}

const connect = (platform: TestPlatform) => {
  const pair = createInProcessChannelPair<unknown, ToCore>({ clone: structuredClone });
  const results: unknown[] = [];
  pair.core.onMessage((message) => results.push(message));
  connectCore({
    channel: pair.app,
    platform,
    sockets: new RecordingSockets(),
    log: () => undefined,
  });
  return { core: pair.core, results };
};

describe('PlatformHost', () => {
  let secrets: MemorySecretStore;

  beforeEach(async () => {
    secrets = new MemorySecretStore();
    await secrets.set('credentials/1', 'staré');
  });

  it('answers secrets.replace with the store result', async () => {
    const { core, results } = connect(createTestPlatform(secrets));

    core.post({
      type: 'platform.call',
      id: 7,
      call: { type: 'secrets.replace', key: 'credentials/1', expected: 'staré', next: 'nové' },
    });
    core.post({
      type: 'platform.call',
      id: 8,
      call: { type: 'secrets.replace', key: 'credentials/1', expected: 'staré', next: 'iné' },
    });

    await vi.waitFor(() => {
      expect(results).toHaveLength(2);
    });
    expect(results).toEqual(
      expect.arrayContaining([
        { type: 'platform.result', id: 7, result: { ok: true, value: true } },
        { type: 'platform.result', id: 8, result: { ok: true, value: false } },
      ]),
    );
    expect(await secrets.get('credentials/1')).toBe('nové');
  });

  it('turns a rejected platform call into an error result', async () => {
    const { core, results } = connect(createTestPlatform(new LockedSecretStore()));

    core.post({
      type: 'platform.call',
      id: 3,
      call: { type: 'secrets.replace', key: 'credentials/1', expected: 'a', next: 'b' },
    });

    await vi.waitFor(() => {
      expect(results).toEqual([
        {
          type: 'platform.result',
          id: 3,
          result: { ok: false, error: { code: 'internal', message: expect.any(String) as string } },
        },
      ]);
    });
  });

  it('validates document names', async () => {
    const platform = createTestPlatform(secrets);
    const { core, results } = connect(platform);
    platform.documents.values.set('device-settings', { offlineWindow: '3m' });

    core.post({ type: 'platform.call', id: 1, call: { type: 'document.read', name: 'secrets' } });
    core.post({
      type: 'platform.call',
      id: 2,
      call: { type: 'document.read', name: 'device-settings' },
    });

    await vi.waitFor(() => {
      expect(results).toHaveLength(2);
    });
    expect(results).toEqual(
      expect.arrayContaining([
        {
          type: 'platform.result',
          id: 1,
          result: {
            ok: false,
            error: { code: 'validation_failed', message: expect.any(String) as string },
          },
        },
        { type: 'platform.result', id: 2, result: { ok: true, value: { offlineWindow: '3m' } } },
      ]),
    );
  });

  it('answers with an error when the platform value cannot cross the channel', async () => {
    const platform = createTestPlatform(secrets);
    const { core, results } = connect(platform);
    platform.documents.values.set('device-settings', { read: () => 'not cloneable' });

    core.post({
      type: 'platform.call',
      id: 5,
      call: { type: 'document.read', name: 'device-settings' },
    });

    await vi.waitFor(() => {
      expect(results).toEqual([
        {
          type: 'platform.result',
          id: 5,
          result: {
            ok: false,
            error: { code: 'internal', message: 'Platform result could not be sent to the core' },
          },
        },
      ]);
    });
  });
});
