import type { SlackStub } from '@relay/config/test-infra';
import {
  ChatRateLimitedError,
  ChatUnreachableError,
  ForbiddenError,
  ProviderError,
  ReauthorizationRequiredError,
} from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LiveHarness, messageEvent, startLiveHarness } from './support/live-harness';
import { accessOf, providerFor, recordingListener } from './support/slack';

describe('SlackChatProvider live connection', () => {
  let live: LiveHarness;
  let stub: SlackStub;

  beforeEach(async () => {
    live = await startLiveHarness();
    stub = live.stub;
  });

  afterEach(async () => {
    await live.close();
  });

  it('opens the replacement before it closes the old connection on a refresh', async () => {
    const listener = await live.open();

    stub.socket.disconnect('warning');

    await vi.waitFor(() => {
      expect(stub.socket.acceptedCount).toBe(2);
      expect(stub.socket.connectionCount).toBe(1);
    });
    expect(listener.events).toEqual([{ type: 'resync' }]);
    stub.socket.sendEvent(messageEvent(1));
    await vi.waitFor(() => {
      expect(listener.events.at(-1)).toMatchObject({ type: 'message' });
    });
  });

  it('reconnects after a lost connection and asks for a resync', async () => {
    const listener = await live.open();
    stub.failNext('apps.connections.open', { status: 503 });

    stub.socket.dropConnections();

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
    expect(listener.closed).toEqual([]);
  });

  it('tells an unreachable Slack from a socket that is only blocked', async () => {
    const listener = await live.open();
    stub.socket.sendsHello = false;
    stub.socket.dropConnections();
    await vi.waitFor(() => {
      expect(listener.interruptions.length).toBeGreaterThan(0);
    });
    expect(listener.interruptions[0]).not.toBeInstanceOf(ChatUnreachableError);
    expect(listener.restored.count).toBe(0);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      stub.failNext('apps.connections.open', { status: 503 });
    }
    await vi.waitFor(() => {
      expect(listener.interruptions.at(-1)).toBeInstanceOf(ChatUnreachableError);
    });
    stub.socket.sendsHello = true;

    await vi.waitFor(() => {
      expect(listener.restored.count).toBe(1);
    });
    expect(listener.closed).toEqual([]);
  });

  it('reports a lost connection at once when Slack limits the way back', async () => {
    const listener = await live.open();
    stub.failNext('apps.connections.open', { status: 429, headers: { 'retry-after': '3600' } });

    stub.socket.dropConnections();

    await vi.waitFor(() => {
      expect(listener.interruptions.length).toBeGreaterThan(1);
    });
    expect(listener.interruptions[0]).toBeInstanceOf(ChatRateLimitedError);
    expect(stub.requestsTo('apps.connections.open')).toHaveLength(2);
    expect(listener.closed).toEqual([]);
  });

  it('slows down when connections keep closing right after they open', async () => {
    await live.open({ socket: { reconnect: { firstDelayMs: 200, maxDelayMs: 2000 } } });

    stub.socket.dropConnections();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(stub.requestsTo('apps.connections.open')).toHaveLength(1);

    await vi.waitFor(() => {
      expect(stub.socket.acceptedCount).toBe(2);
    });
  });

  it('replaces a connection that stopped answering', async () => {
    const listener = await live.open({
      socket: { pingIntervalMs: 50, reconnect: { firstDelayMs: 10, maxDelayMs: 20 } },
    });

    stub.socket.freeze();

    await vi.waitFor(() => {
      expect(stub.socket.acceptedCount).toBe(2);
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
  });

  it('keeps a quiet but healthy connection', async () => {
    const listener = await live.open({ socket: { pingIntervalMs: 20 } });

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(stub.socket.acceptedCount).toBe(1);
    expect(listener.events).toEqual([]);
  });

  it('treats a clock jump as a sleep and reconnects', async () => {
    let offset = 0;
    const listener = await live.open({
      socket: { pingIntervalMs: 50, now: () => Date.now() + offset },
    });

    offset = 3_600_000;

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
  });

  it('stops for good when Socket Mode is turned off', async () => {
    const listener = await live.open();

    stub.socket.disconnect('link_disabled');

    await vi.waitFor(() => {
      expect(listener.closed).toHaveLength(1);
      expect(stub.socket.connectionCount).toBe(0);
    });
    expect(listener.closed[0]).toBeInstanceOf(ForbiddenError);
    expect(stub.socket.acceptedCount).toBe(1);
  });

  it('asks for a resync when Slack drops events', async () => {
    const listener = await live.open();

    stub.socket.sendRaw('not json');
    stub.socket.sendRaw({
      envelope_id: 'limited',
      type: 'events_api',
      payload: { type: 'app_rate_limited', minute_rate_limited: 1 },
    });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'resync' }]);
      expect(stub.socket.acknowledged).toEqual(['limited']);
    });
  });

  it('rejects when the first connection fails and leaves nothing open', async () => {
    const provider = providerFor(stub);
    const listener = recordingListener();
    stub.socket.sendsHello = false;

    await expect(provider.openLive(accessOf(stub), listener)).rejects.toThrow(ProviderError);
    await vi.waitFor(() => {
      expect(stub.socket.connectionCount).toBe(0);
    });
    expect(stub.socket.acceptedCount).toBe(1);

    stub.self.appToken = 'xapp-changed';
    const stale = accessOf(stub);
    stub.self.appToken = 'xapp-rotated';
    await expect(provider.openLive(stale, listener)).rejects.toThrow(ReauthorizationRequiredError);
  });

  it('refuses a socket address outside Slack', async () => {
    const provider = providerFor(stub);
    stub.failNext('apps.connections.open', {
      status: 200,
      body: { ok: true, url: 'ws://127.0.0.1:1/?ticket=secret-ticket' },
    });

    const opening = provider.openLive(accessOf(stub), recordingListener());

    await expect(opening).rejects.toThrow(ProviderError);
    await expect(opening).rejects.not.toThrow('secret-ticket');
  });

  it('closes at once and delivers nothing afterwards', async () => {
    const listener = await live.open();
    stub.failNext('conversations.info', 'hang');
    stub.socket.sendEvent(messageEvent(1));
    await vi.waitFor(() => {
      expect(stub.requestsTo('conversations.info')).toHaveLength(1);
    });
    const startedAt = Date.now();
    await live.closeSession();
    expect(Date.now() - startedAt).toBeLessThan(500);

    await vi.waitFor(() => {
      expect(stub.socket.connectionCount).toBe(0);
    });
    expect(listener.events).toEqual([]);
    expect(listener.closed).toEqual([]);
  });
});
