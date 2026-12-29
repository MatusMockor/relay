import type { SlackStub } from '@relay/config/test-infra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LiveHarness, messageEvent, startLiveHarness } from './support/live-harness';
import { channel, slackMessage, slackTs, slackUser } from './support/slack';

describe('SlackChatProvider live events', () => {
  let live: LiveHarness;
  let stub: SlackStub;

  beforeEach(async () => {
    live = await startLiveHarness();
    stub = live.stub;
  });

  afterEach(async () => {
    await live.close();
  });

  it('delivers a new message and announces a conversation it did not know', async () => {
    const listener = await live.open();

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
    await live.open();
    stub.failNext('conversations.info', 'hang');

    const envelopeId = stub.socket.sendEvent(messageEvent(1));

    await vi.waitFor(() => {
      expect(stub.requestsTo('conversations.info')).toHaveLength(1);
      expect(stub.socket.acknowledged).toEqual([envelopeId]);
    });
  });

  it('acknowledges a repeated event but delivers it once', async () => {
    const listener = await live.open();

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
    const listener = await live.open();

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
    const listener = await live.open();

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

  it('delivers waiting messages before the resync that follows them', async () => {
    const listener = await live.open({ web: { timeoutMs: 100, retryDelaysMs: [10] } });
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

  it('asks for a resync when a message cannot be identified', async () => {
    const listener = await live.open();
    const unreadable = { ...slackMessage(1), ts: 'nonsense' };

    stub.socket.sendEvent({ channel: 'C1', ...unreadable });
    stub.socket.sendEvent({
      type: 'message',
      subtype: 'message_changed',
      hidden: true,
      channel: 'C1',
      ts: slackTs(3),
      message: unreadable,
    });
    stub.socket.sendEvent({ type: 'message', subtype: 'message_deleted', channel: 'C1' });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([
        { type: 'conversationsChanged', externalId: 'C1' },
        { type: 'resync' },
        { type: 'resync' },
        { type: 'resync' },
      ]);
    });
  });

  it('delivers a message whose optional details are broken', async () => {
    const listener = await live.open();

    stub.socket.sendEvent(messageEvent(1, { edited: {}, subtype: 7, hidden: 'nie' }));

    await vi.waitFor(() => {
      expect(listener.events.at(-1)).toMatchObject({
        type: 'message',
        change: 'created',
        message: { ts: slackTs(1), text: 'Správa 1', editedAt: null },
      });
    });
  });
});
