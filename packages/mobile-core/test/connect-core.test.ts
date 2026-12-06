import { MAIL_PAPER } from '@relay/client/mail-html';
import { MessageIdSchema } from '@relay/shared/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInProcessChannelPair,
  type InProcessChannelPair,
} from '../src/channel/in-process-channel';
import type { MailPageRequest } from '../src/protocol/mobile-request';
import { connectCore, type CoreConnection } from '../src/rn/connect-core';
import { ManualCore } from './support/manual-core';
import { startCoreHostHarness } from './support/core-host-harness';
import { createTestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';

const NOT_RUNNING = { code: 'internal', message: 'Jadro aplikácie nebeží.' };
const STOPPED_IN_FLIGHT = { ...NOT_RUNNING, delivery: 'uncertain' };

const PAGE_REQUEST: MailPageRequest = {
  kind: 'mail.page',
  messageId: MessageIdSchema.parse('m-1'),
  allowRemote: false,
  palette: MAIL_PAPER,
  inlineParts: [],
};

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

  it('settles calls and streams when the real core confirms the shutdown', async () => {
    const harness = startCoreHostHarness();
    const { connection } = harness;
    await connection.ready;
    const onError = vi.fn();
    connection.bridge.subscribe('local.events', { onEvent: () => undefined, onError });
    const pending = connection.bridge.invoke('local.accounts.list');

    const first = connection.shutdown();
    const second = connection.shutdown();

    expect(second).toBe(first);
    expect(await pending).toEqual({ ok: false, error: STOPPED_IN_FLIGHT });
    expect(onError).toHaveBeenCalledWith(NOT_RUNNING);
    await first;
    await harness.host.close();
    expect(harness.logs).not.toContain('warn: The core did not confirm the shutdown in time');
    expect(await connection.bridge.invoke('local.accounts.list')).toEqual({
      ok: false,
      error: NOT_RUNNING,
    });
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
      error: { code: 'internal', message: 'Malformed core reply', delivery: 'uncertain' },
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
    await vi.waitFor(() => {
      expect(core.received.at(-1)).toEqual({ type: 'stream.cancel', envelope: { streamId } });
    });
  });

  it('fails pending invokes when the transport to the core is lost', async () => {
    const core = new ManualCore(pair.core);
    const transport = { broken: false };
    const connection = connectCore({
      channel: {
        post: (message) => {
          if (transport.broken) {
            JSON.parse('{');
          }
          return pair.app.post(message);
        },
        onMessage: (listener) => pair.app.onMessage(listener),
      },
      platform: createTestPlatform(),
      sockets,
      log: (level, line) => logs.push(`${level}: ${line}`),
    });
    const pending = connection.bridge.invoke('local.accounts.list');
    await vi.waitFor(() => {
      expect(core.types()).toEqual(['invoke']);
    });
    transport.broken = true;

    connection.postPower('suspend');

    expect(await pending).toEqual({
      ok: false,
      error: {
        code: 'internal',
        message: 'Spojenie s jadrom aplikácie sa prerušilo.',
        delivery: 'uncertain',
      },
    });
  });

  it('keeps shutting down the real core when a stream handler fails', async () => {
    const harness = startCoreHostHarness();
    const { connection } = harness;
    await connection.ready;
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
    await harness.host.close();

    expect(onError).toHaveBeenCalledWith(NOT_RUNNING);
    expect(harness.logs).not.toContain('warn: The core did not confirm the shutdown in time');
  });

  it('fails a pending mobile request when the core shuts down', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const pending = connection.request(PAGE_REQUEST);
    await vi.waitFor(() => {
      expect(core.types()).toEqual(['mobile.invoke']);
    });

    await connection.shutdown();

    expect(await pending).toEqual({ ok: false, error: STOPPED_IN_FLIGHT });
    expect(await connection.request(PAGE_REQUEST)).toEqual({ ok: false, error: NOT_RUNNING });
  });

  it('settles a mobile request whose result is malformed with internal', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const pending = connection.request(PAGE_REQUEST);
    await vi.waitFor(() => {
      expect(core.types()).toEqual(['mobile.invoke']);
    });

    core.post({ type: 'mobile.result', id: 1, result: { ok: true, data: { status: 'ready' } } });

    expect(await pending).toEqual({
      ok: false,
      error: { code: 'internal', message: 'Malformed core reply', delivery: 'uncertain' },
    });
  });

  it('settles a result of the wrong kind as a malformed reply', async () => {
    const core = new ManualCore(pair.core);
    const connection = connect();
    const accounts = connection.bridge.invoke('local.accounts.list');
    const page = connection.request(PAGE_REQUEST);
    await vi.waitFor(() => {
      expect(core.types()).toEqual(['invoke', 'mobile.invoke']);
    });

    core.post({ type: 'mobile.result', id: 1, result: { ok: true, data: { status: 'gone' } } });
    core.post({ type: 'invoke.result', id: 2, result: { ok: true, data: [] } });

    const malformed = {
      ok: false,
      error: { code: 'internal', message: 'Malformed core reply', delivery: 'uncertain' },
    };
    expect(await accounts).toEqual(malformed);
    expect(await page).toEqual(malformed);
  });
});
