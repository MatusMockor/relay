import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { ChatLiveSession } from '@relay/engine';
import { ForbiddenError, ProviderError, ReauthorizationRequiredError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlackChatProviderOptions } from '../src';
import {
  accessOf,
  channel,
  directMessage,
  providerFor,
  recordingListener,
  slackMessage,
  slackTs,
  slackUser,
} from './support/slack';

describe('SlackChatProvider live session', () => {
  let stub: SlackStub;
  let session: ChatLiveSession | null;

  const open = async (options: SlackChatProviderOptions = {}) => {
    const listener = recordingListener();
    const provider = providerFor(stub, options);
    session = await provider.openLive(accessOf(stub), listener);
    return listener;
  };

  const messageEvent = (index: number, extra: object = {}) => ({
    channel: 'C1',
    channel_type: 'channel',
    ...slackMessage(index, extra),
  });

  beforeEach(async () => {
    session = null;
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'));
    stub.conversations.push(channel('C1', 'general'), directMessage('D1', 'U1ALICE'));
  });

  afterEach(async () => {
    await session?.close();
    await stub.close();
  });

  it('delivers a new message and announces a conversation it did not know', async () => {
    const listener = await open();

    stub.socket.sendEvent(messageEvent(1, { text: 'Ahoj <@U0OWNER>' }));

    await vi.waitFor(() => {
      expect(listener.events).toHaveLength(2);
    });
    expect(listener.events).toMatchObject([
      { type: 'conversationsChanged', externalId: 'C1' },
      {
        type: 'message',
        change: 'created',
        message: { externalId: 'C1', ts: slackTs(1), authorName: 'Alica', mentionsSelf: true },
      },
    ]);
  });

  it('acknowledges an envelope before its slow processing ends', async () => {
    await open();
    stub.failNext('conversations.info', 'hang');

    const envelopeId = stub.socket.sendEvent(messageEvent(1));

    await vi.waitFor(() => {
      expect(stub.requestsTo('conversations.info')).toHaveLength(1);
      expect(stub.socket.acknowledged).toEqual([envelopeId]);
    });
  });

  it('acknowledges a repeated event but delivers it once', async () => {
    const listener = await open();

    stub.socket.sendEvent(messageEvent(1), 'Ev1');
    stub.socket.sendEvent(messageEvent(1), 'Ev1');
    stub.socket.sendEvent(messageEvent(2), 'Ev2');

    await vi.waitFor(() => {
      expect(listener.events.filter(({ type }) => type === 'message')).toHaveLength(2);
    });
    expect(stub.socket.acknowledged).toHaveLength(3);
  });

  it('keeps the order of events and drops channels the owner has not joined', async () => {
    stub.conversations.push(channel('C2', 'cudzi', { is_member: false }));
    const listener = await open();

    stub.socket.sendEvent({ ...messageEvent(1), channel: 'C2' });
    stub.socket.sendEvent(messageEvent(2));
    stub.socket.sendEvent({
      type: 'message',
      subtype: 'message_changed',
      hidden: true,
      channel: 'C1',
      message: slackMessage(2, { text: 'Oprava', edited: { ts: slackTs(3) } }),
    });
    stub.socket.sendEvent({
      type: 'reaction_added',
      user: 'U1ALICE',
      reaction: 'wave::skin-tone-3',
      item: { type: 'message', channel: 'C1', ts: slackTs(2) },
    });
    stub.socket.sendEvent({
      type: 'message',
      subtype: 'message_deleted',
      hidden: true,
      channel: 'C1',
      deleted_ts: slackTs(2),
      previous_message: { ts: slackTs(2), thread_ts: slackTs(1) },
    });

    await vi.waitFor(() => {
      expect(listener.events).toHaveLength(5);
    });
    expect(listener.events.slice(1)).toMatchObject([
      { type: 'message', change: 'created', message: { externalId: 'C1' } },
      { type: 'message', change: 'updated', message: { text: 'Oprava' } },
      { type: 'reaction', name: 'wave::skin-tone-3', memberId: 'U1ALICE', active: true },
      { type: 'messageRemoved', ts: slackTs(2), threadTs: slackTs(1) },
    ]);
  });

  it('maps directory changes', async () => {
    const listener = await open();

    stub.socket.sendEvent({ type: 'channel_rename', channel: { id: 'C1', name: 'novy' } });
    stub.socket.sendEvent({ type: 'im_close', channel: 'D1', user: 'U1ALICE' });
    stub.socket.sendEvent({ type: 'member_joined_channel', channel: 'C1', user: 'U1ALICE' });
    stub.socket.sendEvent({ type: 'member_joined_channel', channel: 'C1', user: 'U0OWNER' });
    stub.socket.sendEvent({ type: 'user_change', user: slackUser('U1ALICE', 'Alica N.') });
    stub.socket.sendEvent({ type: 'emoji_changed', subtype: 'add', name: 'x' });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([
        { type: 'conversationsChanged', externalId: 'C1' },
        { type: 'conversationsChanged', externalId: 'D1' },
        { type: 'conversationsChanged', externalId: 'C1' },
        { type: 'membersChanged', memberId: 'U1ALICE' },
        { type: 'emojiChanged' },
      ]);
    });
  });

  it('opens the replacement before it closes the old connection on a refresh', async () => {
    const listener = await open();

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
    const listener = await open();
    stub.failNext('apps.connections.open', { status: 503 });

    stub.socket.dropConnections();

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
    expect(listener.closed).toEqual([]);
  });

  it('slows down when connections keep closing right after they open', async () => {
    await open({ socket: { reconnect: { firstDelayMs: 200, maxDelayMs: 2000 } } });

    stub.socket.dropConnections();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(stub.requestsTo('apps.connections.open')).toHaveLength(1);

    await vi.waitFor(() => {
      expect(stub.socket.acceptedCount).toBe(2);
    });
  });

  it('replaces a connection that stopped answering', async () => {
    const listener = await open({
      socket: { pingIntervalMs: 50, reconnect: { firstDelayMs: 10, maxDelayMs: 20 } },
    });

    stub.socket.freeze();

    await vi.waitFor(() => {
      expect(stub.socket.acceptedCount).toBe(2);
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
  });

  it('keeps a quiet but healthy connection', async () => {
    const listener = await open({ socket: { pingIntervalMs: 20 } });

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(stub.socket.acceptedCount).toBe(1);
    expect(listener.events).toEqual([]);
  });

  it('treats a clock jump as a sleep and reconnects', async () => {
    let offset = 0;
    const listener = await open({
      socket: { pingIntervalMs: 50, now: () => Date.now() + offset },
    });

    offset = 3_600_000;

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'resync' }]);
    });
  });

  it('stops for good when Socket Mode is turned off', async () => {
    const listener = await open();

    stub.socket.disconnect('link_disabled');

    await vi.waitFor(() => {
      expect(listener.closed).toHaveLength(1);
      expect(stub.socket.connectionCount).toBe(0);
    });
    expect(listener.closed[0]).toBeInstanceOf(ForbiddenError);
    expect(stub.socket.acceptedCount).toBe(1);
  });

  it('stops for good when the tokens are revoked', async () => {
    const listener = await open();

    stub.socket.sendEvent({ type: 'tokens_revoked', tokens: { oauth: ['U0OWNER'] } });

    await vi.waitFor(() => {
      expect(listener.closed[0]).toBeInstanceOf(ReauthorizationRequiredError);
      expect(stub.socket.connectionCount).toBe(0);
    });
  });

  it('ignores a revoked token and an event of somebody else', async () => {
    const listener = await open();

    stub.socket.sendEvent({ type: 'tokens_revoked', tokens: { oauth: ['U1ALICE'] } });
    stub.socket.sendEvent({ type: 'emoji_changed' }, 'EvForeign', 'U1ALICE');
    stub.socket.sendEvent({ type: 'user_change', user: slackUser('U1ALICE', 'Alica') });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'membersChanged', memberId: 'U1ALICE' }]);
    });
    expect(listener.closed).toEqual([]);
  });

  it('delivers waiting messages before the resync that follows them', async () => {
    const listener = await open({ web: { timeoutMs: 100, retryDelaysMs: [10] } });
    stub.failNext('conversations.info', 'hang');

    stub.socket.sendEvent(messageEvent(1));
    stub.socket.sendRaw({
      envelope_id: 'limited',
      type: 'events_api',
      payload: { type: 'app_rate_limited' },
    });

    await vi.waitFor(() => {
      expect(listener.events.map(({ type }) => type)).toEqual([
        'conversationsChanged',
        'message',
        'resync',
      ]);
    });
  });

  it('asks for a resync when Slack drops events', async () => {
    const listener = await open();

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
    const listener = await open();
    stub.failNext('conversations.info', 'hang');
    stub.socket.sendEvent(messageEvent(1));
    await vi.waitFor(() => {
      expect(stub.requestsTo('conversations.info')).toHaveLength(1);
    });
    const startedAt = Date.now();
    await session?.close();
    expect(Date.now() - startedAt).toBeLessThan(500);

    await vi.waitFor(() => {
      expect(stub.socket.connectionCount).toBe(0);
    });
    expect(listener.events).toEqual([]);
    expect(listener.closed).toEqual([]);
  });
});
