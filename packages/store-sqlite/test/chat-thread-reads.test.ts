import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildConnection,
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  countRows,
  createChatTestStore,
  GENERAL,
  RANDOM,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('read positions of threads', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
  });

  afterEach(() => {
    store.database.close();
  });

  const advance = (root: number, offset: number, conversationId = GENERAL) =>
    store.chat.threadReads.advance(conversationId, new Map([[tsAt(root), tsAt(offset)]]));

  const waiting = (conversationId = GENERAL) =>
    store.database.sqlite
      .prepare<[string], { ts: string }>(
        'select ts from chat_messages where awaits_owner = 1 and conversation_id = ? order by ts',
      )
      .all(conversationId)
      .map(({ ts }) => ts);

  it('moves only forward and apart for each thread', async () => {
    const { threadReads } = store.chat;
    await advance(1, 5);
    await advance(1, 3);
    await advance(2, 4);

    expect(await threadReads.find(GENERAL, tsAt(1))).toBe(tsAt(5));
    expect(await threadReads.find(GENERAL, tsAt(2))).toBe(tsAt(4));
    expect(await threadReads.find(RANDOM, tsAt(1))).toBeNull();
    await advance(1, 6);
    expect(await threadReads.find(GENERAL, tsAt(1))).toBe(tsAt(6));
  });

  it('settles every waiting reply up to the position, however many there are', async () => {
    const reply = (offset: number, root = 1, conversationId = GENERAL) =>
      buildMessage(offset, { conversationId, threadTs: tsAt(root), awaitsOwner: true });
    await storeMessages(store.chat, [
      ...Array.from({ length: 700 }, (_, index) => reply(10 + index)),
      reply(900),
      reply(901, 2),
    ]);
    await storeMessages(store.chat, [reply(10, 1, RANDOM)], RANDOM);

    expect(await advance(1, 800)).toBe(true);

    expect(waiting()).toEqual([tsAt(900), tsAt(901)]);
    expect(waiting(RANDOM)).toEqual([tsAt(10)]);
    expect(await advance(1, 800)).toBe(false);
    expect(await store.chat.threadReads.advance(GENERAL, new Map())).toBe(false);
  });

  it('prunes old positions and drops them with their conversation', async () => {
    await advance(1, 5);
    await advance(2, 9);
    await advance(1, 9, RANDOM);

    expect(await store.chat.threadReads.prune(tsAt(6))).toBe(1);
    expect(await store.chat.threadReads.find(GENERAL, tsAt(1))).toBeNull();
    await store.chat.conversations.deleteWithMessages(GENERAL);

    expect(countRows(store.database, 'chat_thread_reads')).toBe(1);
  });

  it('tracks a new connection since it was made, also after it is saved again', async () => {
    const { connections, threadReads } = store.chat;
    await connections.save(buildConnection(CONNECTION, { createdAt: '2027-01-01T00:00:00.000Z' }));

    expect(await threadReads.trackedSince(GENERAL)).toBe('2026-12-01T08:00:00.000Z');
  });
});
