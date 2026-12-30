import { type ChatConversationId, chatConversationId } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { awaitingQuery } from '../src/repositories/chat/chat-awaiting-query';
import {
  buildEntry,
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  createChatTestStore,
  GENERAL,
  RANDOM,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('messages waiting for the owner', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
  });

  afterEach(() => {
    store.database.close();
  });

  const awaiting = async (ids: readonly ChatConversationId[], mentionsOnly = false) => {
    const found = await store.chat.messages.latestAwaiting({ conversationIds: ids, mentionsOnly });
    return found.map(({ text }) => text).sort();
  };

  it('returns the newest unread message of each asked conversation', async () => {
    await storeMessages(store.chat, [buildMessage(1), buildMessage(2)]);
    await storeMessages(store.chat, [buildMessage(3, { conversationId: RANDOM })], RANDOM);
    await store.chat.conversations.recordActivity(GENERAL, { lastReadTs: tsAt(1) });

    expect(await awaiting([GENERAL, RANDOM])).toEqual(['Správa 2', 'Správa 3']);
    expect(await awaiting([RANDOM])).toEqual(['Správa 3']);
    expect(await awaiting([])).toEqual([]);
  });

  it('returns nothing once the conversation is read up to the message', async () => {
    await storeMessages(store.chat, [buildMessage(1), buildMessage(2)]);
    await store.chat.conversations.recordActivity(GENERAL, { lastReadTs: tsAt(2) });

    expect(await awaiting([GENERAL])).toEqual([]);
  });

  it('finds the last mention behind newer messages without one', async () => {
    await storeMessages(store.chat, [
      buildMessage(1, { mentionsSelf: true }),
      buildMessage(2, { mentionsSelf: true }),
      buildMessage(3),
    ]);

    expect(await awaiting([GENERAL], true)).toEqual(['Správa 2']);
    expect(await awaiting([GENERAL], false)).toEqual(['Správa 3']);
  });

  it('skips own and system messages and replies hidden in a thread', async () => {
    await storeMessages(store.chat, [
      buildMessage(1),
      buildMessage(2, { isSystem: true }),
      buildMessage(3, { threadTs: tsAt(1) }),
    ]);

    expect(await awaiting([GENERAL])).toEqual(['Správa 1']);
  });

  it('drops what the owner answered in the channel, also from another device', async () => {
    await storeMessages(store.chat, [
      buildMessage(1, { mentionsSelf: true }),
      buildMessage(2, { isOwn: true }),
    ]);
    expect(await awaiting([GENERAL], true)).toEqual([]);

    await storeMessages(store.chat, [buildMessage(3, { mentionsSelf: true })]);
    expect(await awaiting([GENERAL], true)).toEqual(['Správa 3']);
  });

  it('drops only the message whose thread the owner answered', async () => {
    await storeMessages(store.chat, [
      buildMessage(1, { mentionsSelf: true }),
      buildMessage(2, { mentionsSelf: true }),
      buildMessage(3, { isOwn: true, threadTs: tsAt(2) }),
    ]);

    expect(await awaiting([GENERAL], true)).toEqual(['Správa 1']);
  });

  it('asks more conversations than one statement can hold', async () => {
    const ids = Array.from({ length: 1_200 }, (_, index) =>
      chatConversationId(CONNECTION, `D${String(index)}`),
    );
    for (const id of ids) {
      await store.chat.conversations.upsert(buildEntry(id, CONNECTION, { kind: 'direct' }));
      await storeMessages(store.chat, [buildMessage(1, { conversationId: id })], id);
    }

    expect(await awaiting(ids)).toHaveLength(1_200);
  }, 30_000);

  it('lists only conversations with unread messages that are not archived', async () => {
    const { conversations } = store.chat;
    await conversations.recordActivity(GENERAL, { unreadCount: 2 });
    await conversations.recordActivity(RANDOM, { unreadCount: 1 });
    await conversations.upsert(buildEntry(RANDOM, CONNECTION, { archived: true }));

    expect((await conversations.listUnread()).map(({ id }) => id)).toEqual([GENERAL]);
  });

  it('reads messages only through indexes', () => {
    const { sql, params } = awaitingQuery(store.database.db, [GENERAL], true).toSQL();
    const plan = store.database.sqlite
      .prepare<unknown[], { detail: string }>(`explain query plan ${sql}`)
      .all(...params)
      .map(({ detail }) => detail)
      .join('\n');

    expect(plan).not.toMatch(/SCAN (chat_messages|candidate|answer)/);
    expect(plan).not.toContain('TEMP B-TREE');
  });
});
