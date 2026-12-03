import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInProcessChannelPair,
  type InProcessChannelPair,
} from '../src/channel/in-process-channel';
import { connectCore, type CoreConnection } from '../src/rn/connect-core';
import { CoreBootError } from '../src/rn/core-boot-error';
import { ManualCore } from './support/manual-core';
import { createTestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';

const NOT_RUNNING = { code: 'internal', message: 'Jadro aplikácie nebeží.' };

describe('connectCore', () => {
  let pair: InProcessChannelPair<unknown, unknown>;
  let sockets: RecordingSockets;
  let logs: string[];

  const connect = (shutdownTimeoutMs?: number): CoreConnection =>
    connectCore({
      channel: pair.app,
      platform: createTestPlatform(),
      sockets,
      log: (level, line) => logs.push(`${level}: ${line}`),
      ...(shutdownTimeoutMs === undefined ? {} : { shutdownTimeoutMs }),
    });

  beforeEach(() => {
    pair = createInProcessChannelPair<unknown, unknown>({ clone: structuredClone });
    sockets = new RecordingSockets();
    logs = [];
  });

  it('settles calls and streams when the core confirms the shutdown', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const onError = vi.fn();
    const pending = connection.bridge.invoke('local.accounts.list');
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError });

    const first = connection.shutdown();
    const second = connection.shutdown();

    expect(second).toBe(first);
    expect(await pending).toEqual({ ok: false, error: NOT_RUNNING });
    expect(onError).toHaveBeenCalledWith(NOT_RUNNING);
    await first;
    expect(core.types()).toEqual(['invoke', 'stream.start', 'shutdown']);
    expect(sockets.closed).toBe(1);
    await expect(connection.ready).rejects.toBeInstanceOf(CoreBootError);
  });

  it('finishes the shutdown when the core never confirms it', async () => {
    const core = new ManualCore(pair.core, { confirmShutdown: false });
    const connection = connect(20);

    await connection.shutdown();

    expect(core.types()).toEqual(['shutdown']);
    expect(sockets.closed).toBe(1);
    expect(logs).toEqual(['warn: The core did not confirm the shutdown in time']);
  });

  it('posts power and socket messages to the core', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();

    connection.postPower('suspend');
    connection.postPower('resume');
    connection.postSocket({ kind: 'data', socketId: 1, base64: 'AP8Q' });

    await vi.waitFor(() => {
      expect(core.received).toEqual([
        { type: 'power', event: 'suspend' },
        { type: 'power', event: 'resume' },
        { type: 'socket', message: { kind: 'data', socketId: 1, base64: 'AP8Q' } },
      ]);
    });
  });

  it('routes socket messages from the core to the sockets', async () => {
    const core = new ManualCore(pair.core);
    connect();

    core.post({ type: 'socket', message: { kind: 'close', socketId: 1 } });

    await vi.waitFor(() => {
      expect(sockets.received).toEqual([{ kind: 'close', socketId: 1 }]);
    });
  });

  it('settles a call whose result is malformed with internal', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const pending = connection.bridge.invoke('local.accounts.list');
    await vi.waitFor(() => {
      expect(core.types()).toEqual(['invoke']);
    });

    core.post({ type: 'invoke.result', id: 1, result: { ok: 'maybe' } });

    expect(await pending).toEqual({
      ok: false,
      error: { code: 'internal', message: 'Malformed core reply' },
    });
    expect(logs).toEqual([]);
  });

  it('ends a stream whose message is malformed with an internal error', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const onError = vi.fn();
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError });
    await vi.waitFor(() => {
      expect(core.streamIds()).toHaveLength(1);
    });
    const [streamId] = core.streamIds();

    core.post({ type: 'stream.message', message: { streamId, kind: 'weird' } });

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith({ code: 'internal', message: 'Malformed core reply' });
    });
  });

  it('keeps shutting down when a stream handler fails', async () => {
    new ManualCore(pair.core);
    const connection = connect();
    const broken = vi.fn(() => {
      JSON.parse('{');
    });
    const onError = vi.fn();
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError: broken });
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError });

    await connection.shutdown();
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError: broken });
    await vi.waitFor(() => {
      expect(broken).toHaveBeenCalledTimes(2);
    });

    expect(onError).toHaveBeenCalledWith(NOT_RUNNING);
    expect(sockets.closed).toBe(1);
  });
});
