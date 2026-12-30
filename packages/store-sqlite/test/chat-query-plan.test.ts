import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conversationListQuery } from '../src/repositories/chat/chat-conversation-queries';
import {
  channelPageQuery,
  followingQuery,
  searchQuery,
  threadQuery,
  unreadQuery,
} from '../src/repositories/chat/chat-message-queries';
import {
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  createChatTestStore,
  GENERAL,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

interface SqlStatement {
  toSQL(): { sql: string; params: unknown[] };
}

const MESSAGE_COUNT = 5_000;

let store: ChatTestStore;

const planOf = (statement: SqlStatement): string => {
  const { sql, params } = statement.toSQL();
  return store.database.sqlite
    .prepare<unknown[], { detail: string }>(`explain query plan ${sql}`)
    .all(...params)
    .map(({ detail }) => detail)
    .join('\n');
};

describe('chat query plans', () => {
  beforeAll(async () => {
    store = await createChatTestStore();
    await storeMessages(
      store.chat,
      Array.from({ length: MESSAGE_COUNT }, (_, offset) =>
        buildMessage(offset, offset % 5 === 0 ? {} : { threadTs: tsAt(offset - (offset % 5)) }),
      ),
    );
    store.database.sqlite.exec('analyze');
  }, 30_000);

  afterAll(() => {
    store.database.close();
  });

  it('pages a channel by its index without sorting', () => {
    const { db } = store.database;
    const plan = planOf(
      channelPageQuery(db, { conversationId: GENERAL, before: tsAt(2_000), limit: 51 }),
    );

    expect(plan).toContain(
      'chat_messages_channel_idx (conversation_id=? AND in_channel=? AND ts<?)',
    );
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('reads the messages after another one by the index without sorting', () => {
    const plan = planOf(
      followingQuery(store.database.db, {
        conversationId: GENERAL,
        after: tsAt(2_000),
        limit: 51,
      }),
    );

    expect(plan).toContain(
      'chat_messages_channel_idx (conversation_id=? AND in_channel=? AND ts>?)',
    );
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('reads a thread by its index without sorting', () => {
    const plan = planOf(threadQuery(store.database.db, GENERAL, tsAt(100)));

    expect(plan).toContain('chat_messages_thread_idx (conversation_id=? AND root_ts=?)');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('counts unread messages only after the read position', () => {
    expect(planOf(unreadQuery(store.database.db, GENERAL, tsAt(4_900)))).toContain(
      'chat_messages_channel_idx (conversation_id=? AND in_channel=? AND ts>?)',
    );
  });

  it('starts a search from the full-text index', () => {
    const plan = planOf(
      searchQuery(store.database.db, '"sprava"*', {
        text: 'sprava',
        connectionIds: [CONNECTION],
        conversationId: null,
        limit: 20,
      }),
    );

    expect(plan).toContain('chat_messages_fts VIRTUAL TABLE');
    expect(plan).not.toMatch(/SCAN chat_messages(\n|$)/);
  });

  it('orders the conversation lists by an index', () => {
    const { db } = store.database;
    const all = planOf(conversationListQuery(db, null));
    const ofConnection = planOf(conversationListQuery(db, CONNECTION));

    expect(all).toContain('chat_conversations_order_idx');
    expect(all).not.toContain('TEMP B-TREE');
    expect(ofConnection).toContain('chat_conversations_connection_order_idx (connection_id=?)');
    expect(ofConnection).not.toContain('TEMP B-TREE');
  });
});
