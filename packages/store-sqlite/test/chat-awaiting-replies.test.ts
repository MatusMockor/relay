import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { awaitingRepliesQuery } from '../src/repositories/chat/chat-awaiting-query';
import {
  buildMessage,
  type ChatTestStore,
  createChatTestStore,
  GENERAL,
  messageIdAt,
  RANDOM,
  sentAtOf,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('thread replies waiting for the owner', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
    await storeMessages(store.chat, [
      buildMessage(1),
      buildMessage(2, { threadTs: tsAt(1), awaitsOwner: true }),
      buildMessage(3, { threadTs: tsAt(1) }),
      buildMessage(5, { threadTs: tsAt(1), awaitsOwner: true, mentionsSelf: true }),
    ]);
    await storeMessages(
      store.chat,
      [buildMessage(4, { conversationId: RANDOM, threadTs: tsAt(1), awaitsOwner: true })],
      RANDOM,
    );
  });

  afterEach(() => {
    store.database.close();
  });

  const awaiting = async (conversationId: typeof GENERAL | null, limit = 10) => {
    const found = await store.chat.messages.awaitingReplies({ conversationId, limit });
    return found.map(({ text }) => text);
  };

  it('returns them newest first, from every conversation or from one', async () => {
    expect(await awaiting(null)).toEqual(['Správa 5', 'Správa 4', 'Správa 2']);
    expect(await awaiting(GENERAL)).toEqual(['Správa 5', 'Správa 2']);
    expect(await awaiting(null, 1)).toEqual(['Správa 5']);
  });

  it('forgets a reply that was read, removed or pruned', async () => {
    await storeMessages(store.chat, [buildMessage(5, { threadTs: tsAt(1), mentionsSelf: true })]);
    expect(await awaiting(GENERAL)).toEqual(['Správa 2']);

    await store.chat.messages.delete(messageIdAt(2));
    expect(await awaiting(null)).toEqual(['Správa 4']);

    await store.chat.messages.prune(sentAtOf(tsAt(60)));
    expect(await awaiting(null)).toEqual([]);
  });

  it.each([null, GENERAL])('reads them through an index for %s', (conversationId) => {
    const query = awaitingRepliesQuery(store.database.db, { conversationId, limit: 10 });
    const { sql, params } = query.toSQL();
    const plan = store.database.sqlite
      .prepare<unknown[], { detail: string }>(`explain query plan ${sql}`)
      .all(...params)
      .map(({ detail }) => detail)
      .join('\n');

    expect(plan).toContain('chat_messages_awaiting_idx (awaits_owner=?)');
    expect(plan).not.toContain('TEMP B-TREE');
  });
});
