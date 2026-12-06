import { randomUUID } from 'node:crypto';
import { type RealtimeEvent, RealtimeEventSchema } from '@relay/shared/realtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInProcessChannelPair,
  type InProcessChannelPair,
} from '../src/channel/in-process-channel';
import { connectCore, type CoreConnection } from '../src/rn/connect-core';
import { CoreBootError } from '../src/rn/core-boot-error';
import { createTestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';
import { type RouterCore, serveRouterCore } from './support/router-core';

const NOT_RUNNING = { ok: false, error: { code: 'internal', message: 'Jadro aplikácie nebeží.' } };

interface LogRecord {
  readonly level: string;
  readonly line: string;
}

const accountRemoved = (): RealtimeEvent =>
  RealtimeEventSchema.parse({
    type: 'account.removed',
    at: new Date().toISOString(),
    data: { accountId: randomUUID() },
  });

describe('TransportRelayBridge', () => {
  let pair: InProcessChannelPair<unknown, unknown>;
  let connection: CoreConnection;
  let logs: LogRecord[];

  beforeEach(() => {
    pair = createInProcessChannelPair<unknown, unknown>({ clone: structuredClone });
    logs = [];
    connection = connectCore({
      channel: pair.app,
      platform: createTestPlatform(),
      sockets: new RecordingSockets(),
      log: (level, line) => logs.push({ level, line }),
    });
  });

  describe('with a router core', () => {
    let core: RouterCore;

    beforeEach(() => {
      core = serveRouterCore(pair.core);
    });

    afterEach(async () => {
      await core.close();
    });

    it('invokes a channel and returns the router result', async () => {
      expect(await connection.bridge.invoke('local.accounts.list')).toEqual({ ok: true, data: [] });
    });

    it('drops a malformed message and answers with validation_failed', async () => {
      const seen: unknown[] = [];
      pair.app.onMessage((message) => seen.push(message));

      pair.app.post({ type: 'invoke', id: 1, envelope: 42 });
      await vi.waitFor(() => {
        expect(seen).toContainEqual({
          type: 'invoke.result',
          id: 1,
          result: {
            ok: false,
            error: { code: 'validation_failed', message: expect.any(String) as string },
          },
        });
      });

      expect(() => {
        pair.app.post('garbage');
      }).not.toThrow();
      await vi.waitFor(() => {
        expect(logs).toHaveLength(1);
      });
      pair.app.post({ type: 'nope' });
      await vi.waitFor(() => {
        expect(logs).toHaveLength(2);
      });
      pair.core.post('garbage');
      await vi.waitFor(() => {
        expect(logs).toHaveLength(3);
      });
      pair.core.post({ type: 'nope' });
      await vi.waitFor(() => {
        expect(logs).toHaveLength(4);
      });
      expect(logs.map((record) => record.level)).toEqual(['warn', 'warn', 'warn', 'warn']);
      expect(logs[1]?.line).toBe('Dropped a malformed message to the core (unknown type)');
      expect(logs.map((record) => record.line).join()).not.toContain('nope');
    });

    it('streams realtime events and stops on unsubscribe', async () => {
      const events: unknown[] = [];
      const onEnd = vi.fn();
      const unsubscribe = connection.bridge.subscribe('local.events', {
        onEvent: (event) => events.push(event),
        onEnd,
      });
      await vi.waitFor(() => {
        expect(core.harness.core.hub.listenerCount).toBe(2);
      });
      const first = accountRemoved();

      core.harness.core.hub.publish(first);
      await vi.waitFor(() => {
        expect(events).toEqual([first]);
      });
      unsubscribe();
      await vi.waitFor(() => {
        expect(core.received.map((message) => message.type)).toContain('stream.cancel');
      });
      await vi.waitFor(() => {
        expect(core.harness.core.hub.listenerCount).toBe(1);
      });
      core.harness.core.hub.publish(accountRemoved());
      await Promise.resolve();

      expect(events).toEqual([first]);
      expect(onEnd).not.toHaveBeenCalled();
    });
  });

  it('settles pending calls after boot.failed', async () => {
    expect(connection.bridge.isRunning?.()).toBe(true);
    const pending = connection.bridge.invoke('local.accounts.list');
    const onError = vi.fn();
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError });

    pair.core.post({
      type: 'boot.failed',
      error: { code: 'internal', message: 'Migrácia zlyhala' },
    });

    expect(await pending).toEqual({
      ok: false,
      error: { ...NOT_RUNNING.error, delivery: 'uncertain' },
    });
    expect(onError).toHaveBeenCalledWith(NOT_RUNNING.error);
    await expect(connection.ready).rejects.toBeInstanceOf(CoreBootError);
    await expect(connection.ready).rejects.toMatchObject({
      error: { code: 'internal', message: 'Migrácia zlyhala' },
    });
    expect(await connection.bridge.invoke('local.accounts.list')).toEqual(NOT_RUNNING);
    expect(connection.bridge.isRunning?.()).toBe(false);
  });

  it('fails a call whose input cannot cross the channel', async () => {
    const input = { view: 'inbox', toString: () => 'not cloneable' } as never;

    expect(await connection.bridge.invoke('local.threads.list', input)).toEqual({
      ok: false,
      error: { code: 'internal', message: 'Požiadavku sa nepodarilo odoslať jadru aplikácie.' },
    });
  });
});
