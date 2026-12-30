import type { ChatAttentionItem } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_DIRECT_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteConversation,
  remoteMessage,
  tsOf,
} from '../support/chat';

const direct = (minutes: number, text: string, authorId = 'U2') =>
  remoteMessage(minutesBefore(minutes), { externalId: 'D1', text, authorId });

const channel = (minutes: number, text: string, mentionsSelf: boolean) =>
  remoteMessage(minutesBefore(minutes), { text, mentionsSelf });

const summary = (items: readonly ChatAttentionItem[]) =>
  items.map(({ message, isMention }) => [message.text, isMention]);

describe('chat attention', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    engine.provider.directory = engine.provider.directory.map((entry) => ({
      ...entry,
      lastReadTs: tsOf(minutesBefore(60)),
    }));
    await engine.connect();
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: true });
  });

  const sync = async () => {
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.sync.syncConversation(CHAT_DIRECT_ID);
  };

  const attention = async () => summary(await engine.services.messages.attention());

  it('joins mentions in channels with unread direct messages, newest first', async () => {
    engine.provider.messages = [
      channel(9, 'pozri na to', true),
      channel(8, 'len tak', false),
      direct(7, 'máš chvíľu?'),
    ];
    await sync();

    expect(await attention()).toEqual([
      ['máš chvíľu?', false],
      ['pozri na to', true],
    ]);
  });

  it('never calls the provider', async () => {
    engine.provider.messages = [direct(7, 'máš chvíľu?')];
    await sync();
    const before = engine.provider.count('history');

    await attention();

    expect(engine.provider.count('history')).toBe(before);
  });

  it('forgets a message read in Relay', async () => {
    engine.provider.messages = [direct(7, 'máš chvíľu?')];
    await sync();
    expect(await attention()).toHaveLength(1);

    await engine.services.messages.markRead({
      conversationId: CHAT_DIRECT_ID,
      ts: tsOf(minutesBefore(7)),
    });

    expect(await attention()).toEqual([]);
  });

  it('forgets a message read in another client', async () => {
    engine.provider.messages = [direct(7, 'máš chvíľu?')];
    await sync();
    expect(await attention()).toHaveLength(1);
    engine.provider.directory = engine.provider.directory.map((entry) => ({
      ...entry,
      lastReadTs: tsOf(minutesBefore(7)),
    }));

    await engine.sync.syncReadState(CHAT_DIRECT_ID);

    expect(await attention()).toEqual([]);
  });

  it('forgets a message answered in another client', async () => {
    engine.provider.messages = [direct(7, 'máš chvíľu?')];
    await sync();
    expect(await attention()).toHaveLength(1);
    engine.provider.messages = [...engine.provider.messages, direct(-1, 'áno', 'U1')];
    engine.clock.advance(2 * 60_000);
    await sync();

    expect(await attention()).toEqual([]);
  });

  it('leaves out hidden conversations', async () => {
    engine.provider.messages = [direct(7, 'máš chvíľu?')];
    await sync();

    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: false });
    const hidden = await attention();
    await engine.services.conversations.setVisible({ id: CHAT_DIRECT_ID, visible: true });

    expect(hidden).toEqual([]);
    expect(await attention()).toEqual([['máš chvíľu?', false]]);
  });

  it('keeps only mentions of a muted direct conversation', async () => {
    engine.provider.directory = [
      remoteConversation(),
      remoteConversation({
        externalId: 'D1',
        kind: 'direct',
        name: 'U2',
        memberId: 'U2',
        muted: true,
        lastReadTs: tsOf(minutesBefore(60)),
      }),
    ];
    await engine.sync.syncConversations(CHAT_CONNECTION_ID);
    engine.provider.messages = [direct(7, 'bez zmienky')];
    await sync();
    const plain = await attention();
    engine.provider.messages = [
      ...engine.provider.messages,
      remoteMessage(minutesBefore(-1), { externalId: 'D1', text: 'zmienka', mentionsSelf: true }),
    ];
    engine.clock.advance(2 * 60_000);
    await sync();

    expect(plain).toEqual([]);
    expect(await attention()).toEqual([['zmienka', true]]);
  });
});
