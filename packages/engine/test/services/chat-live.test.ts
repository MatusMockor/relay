import { ChatCustomEmojiSchema } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteConversation,
  remoteMessage,
} from '../support/chat';
import type { RemoteChatMessage } from '../../src';

describe('chat live events', () => {
  let engine: ChatTestEngine;

  const receive = (message: RemoteChatMessage, change: 'created' | 'updated' = 'created') =>
    engine.sync.applyLive(CHAT_CONNECTION_ID, { type: 'message', change, message });

  const stored = (ts: string) =>
    engine.repositories.messages.findById(messageIdOf(CHAT_CHANNEL_ID, ts));

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    engine.clock.advance(60_000);
  });

  it('stores a new message once and updates the conversation', async () => {
    const message = remoteMessage(engine.clock.now(), { mentionsSelf: true });

    await receive(message);
    await receive(message);

    const [channel] = await engine.services.conversations.list();
    expect(channel).toMatchObject({
      unreadCount: 1,
      mentionCount: 1,
      latest: { text: 'Ahoj', authorName: 'Boris' },
    });
    expect(engine.events.published).toHaveLength(2);
  });

  it('labels members that the provider left unnamed', async () => {
    const message = remoteMessage(engine.clock.now(), {
      text: 'Čau @U2',
      blocks: [{ type: 'paragraph', content: [{ type: 'member', memberId: 'U2', label: 'U2' }] }],
    });

    await receive(message);

    expect(await stored(message.ts)).toMatchObject({
      text: 'Čau @Boris',
      blocks: [
        { type: 'paragraph', content: [{ type: 'member', memberId: 'U2', label: 'Boris' }] },
      ],
    });
  });

  it('keeps reactions when an update arrives without them', async () => {
    const message = remoteMessage(engine.clock.now(), {
      reactions: [{ name: 'tada', count: 1, memberIds: ['U1'] }],
    });
    await receive(message);
    await receive(
      { ...message, text: 'Upravené', reactions: [], editedAt: engine.clock.now().toISOString() },
      'updated',
    );

    expect(await stored(message.ts)).toMatchObject({
      text: 'Upravené',
      reactions: [{ name: 'tada', mine: true }],
    });
  });

  it('does not bring back a removed message from a stale page', async () => {
    const message = remoteMessage(minutesBefore(5));
    engine.provider.messages = [message];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    await engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'messageRemoved',
      externalId: 'C1',
      ts: message.ts,
      threadTs: null,
    });
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await stored(message.ts)).toBeNull();
    const [channel] = await engine.services.conversations.list();
    expect(channel?.latest).toBeNull();
  });

  it('counts replies that arrive out of order', async () => {
    const root = remoteMessage(minutesBefore(5));
    await receive(root);
    await receive(remoteMessage(minutesBefore(1), { threadTs: root.ts }));
    await receive(remoteMessage(minutesBefore(2), { threadTs: root.ts }));

    expect(await stored(root.ts)).toMatchObject({
      replyCount: 2,
      latestReplyAt: minutesBefore(1).toISOString(),
    });
  });

  it('applies reactions idempotently', async () => {
    const message = remoteMessage(engine.clock.now());
    await receive(message);
    const reaction = {
      type: 'reaction',
      externalId: 'C1',
      ts: message.ts,
      name: 'eyes',
      memberId: 'U2',
      active: true,
    } as const;

    await engine.sync.applyLive(CHAT_CONNECTION_ID, reaction);
    await engine.sync.applyLive(CHAT_CONNECTION_ID, reaction);

    expect((await stored(message.ts))?.reactions).toEqual([
      { name: 'eyes', count: 1, mine: false, memberIds: ['U2'] },
    ]);
  });

  it('ignores channels the owner did not join and asks about them only once', async () => {
    engine.provider.directory.push(remoteConversation({ externalId: 'C7', name: 'cudzí' }));
    const message = remoteMessage(engine.clock.now(), { externalId: 'C7' });
    const before = engine.provider.count('conversation');

    await receive(message);
    await receive(message);

    expect(engine.repositories.tables.messages.size).toBe(0);
    expect(engine.provider.count('conversation')).toBe(before + 1);
  });

  it('opens a new direct conversation on its first message', async () => {
    engine.provider.directory.push(
      remoteConversation({ externalId: 'D7', kind: 'direct', name: 'U2', memberId: 'U2' }),
    );

    await receive(remoteMessage(engine.clock.now(), { externalId: 'D7' }));

    const [newest] = await engine.services.conversations.list();
    expect(newest).toMatchObject({ kind: 'direct', name: 'Boris', unreadCount: 1 });
  });

  it('stores nothing from conversations the owner did not pick', async () => {
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: false });

    await receive(remoteMessage(engine.clock.now()));
    expect(engine.repositories.tables.messages.size).toBe(0);

    await engine.services.conversations.setVisible({ id: CHAT_CHANNEL_ID, visible: true });
    await receive(remoteMessage(engine.clock.now()));
    expect(engine.repositories.tables.messages.size).toBe(1);
    expect(await engine.sync.trackedConversations(CHAT_CONNECTION_ID)).toHaveLength(1);
  });

  it('passes emoji aliases on for the client to resolve', async () => {
    engine.provider.emoji = [
      { name: 'relay', url: 'https://acme.slack.test/relay.png' },
      { name: 'logo', url: 'alias:relay' },
      { name: 'super', url: 'alias:thumbsup' },
    ];

    await engine.sync.syncEmoji(CHAT_CONNECTION_ID);

    const emoji = await engine.services.emoji.list({ connectionId: CHAT_CONNECTION_ID });
    expect(emoji.map(({ name, url }) => [name, url])).toEqual(
      expect.arrayContaining([
        ['logo', 'alias:relay'],
        ['super', 'alias:thumbsup'],
      ]),
    );
    expect(emoji.every((entry) => ChatCustomEmojiSchema.safeParse(entry).success)).toBe(true);
  });

  it('refreshes one member and the custom emoji', async () => {
    engine.provider.people = [{ id: 'U2', displayName: 'Boris K.', avatarUrl: null, isBot: false }];
    engine.provider.emoji = [{ name: 'relay', url: 'https://acme.slack.test/relay.png' }];

    await engine.sync.applyLive(CHAT_CONNECTION_ID, { type: 'membersChanged', memberId: 'U2' });
    await engine.sync.applyLive(CHAT_CONNECTION_ID, { type: 'emojiChanged' });
    await engine.sync.applyLive(CHAT_CONNECTION_ID, { type: 'emojiChanged' });

    const members = await engine.services.members.list({ connectionId: CHAT_CONNECTION_ID });
    expect(members.map(({ displayName }) => displayName)).toContain('Boris K.');
    expect(await engine.services.emoji.list({ connectionId: CHAT_CONNECTION_ID })).toHaveLength(1);
    expect(engine.events.published.filter(({ type }) => type === 'emoji.changed')).toHaveLength(1);
  });
});
