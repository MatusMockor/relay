import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { awaitingRepliesQuery } from '../src/repositories/chat/chat-awaiting-query';
import {
  buildConnection,
  buildEntry,
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  createChatTestStore,
  GENERAL,
  messageIdAt,
  RANDOM,
  sentAtOf,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

const waitingAt = (offset: number, root = 1, conversationId = GENERAL) =>
  buildMessage(offset, { conversationId, threadTs: tsAt(root), awaitsOwner: true });

describe('thread replies waiting for the owner', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
    await store.chat.connections.save(buildConnection(CONNECTION, { showAll: true }));
  });

  afterEach(() => {
    store.database.close();
  });

  const awaiting = async (limit = 10) =>
    (await store.chat.messages.awaitingReplies(limit)).map(({ text }) => text);

  it('returns the newest one of each thread and its newest mention', async () => {
    await storeMessages(store.chat, [
      waitingAt(2),
      { ...waitingAt(3), mentionsSelf: true },
      { ...waitingAt(4), mentionsSelf: true },
      waitingAt(5),
      buildMessage(6, { threadTs: tsAt(1) }),
      waitingAt(8, 7),
    ]);
    await storeMessages(store.chat, [waitingAt(9, 1, RANDOM)], RANDOM);

    expect(await awaiting()).toEqual(['Správa 9', 'Správa 8', 'Správa 5', 'Správa 4']);
    expect(await awaiting(1)).toEqual(['Správa 9']);
  });

  it('counts whole threads into the limit, not their mentions and replies apart', async () => {
    await storeMessages(store.chat, [
      waitingAt(2),
      ...[10, 20, 30].flatMap((root) => [
        { ...waitingAt(root + 1, root), mentionsSelf: true },
        waitingAt(root + 2, root),
      ]),
    ]);

    expect(await awaiting(4)).toEqual([
      'Správa 32',
      'Správa 31',
      'Správa 22',
      'Správa 21',
      'Správa 12',
      'Správa 11',
      'Správa 2',
    ]);
    expect(await awaiting(1)).toEqual(['Správa 32', 'Správa 31']);
  });

  it('leaves room for the others when hidden and muted conversations are full', async () => {
    const { conversations } = store.chat;
    await storeMessages(store.chat, [waitingAt(2)]);
    await storeMessages(
      store.chat,
      Array.from({ length: 30 }, (_, index) => waitingAt(100 + index, 50 + index, RANDOM)),
      RANDOM,
    );
    await conversations.upsert(buildEntry(RANDOM, CONNECTION, { muted: true }));
    expect(await awaiting()).toEqual(['Správa 2']);

    await conversations.upsert(buildEntry(RANDOM, CONNECTION, { archived: true }));
    expect(await awaiting()).toEqual(['Správa 2']);

    await conversations.upsert(buildEntry(RANDOM));
    await store.chat.connections.save(buildConnection());
    await conversations.setVisible(GENERAL, true);
    expect(await awaiting()).toEqual(['Správa 2']);
  });

  it('keeps a mention from a muted conversation', async () => {
    await store.chat.conversations.upsert(buildEntry(GENERAL, CONNECTION, { muted: true }));
    await storeMessages(store.chat, [{ ...waitingAt(2), mentionsSelf: true }, waitingAt(3)]);

    expect(await awaiting()).toEqual(['Správa 2']);
  });

  it('follows the channel for a reply that was sent to it too', async () => {
    await storeMessages(store.chat, [{ ...waitingAt(2), alsoInChannel: true }]);
    expect(await awaiting()).toEqual(['Správa 2']);

    await store.chat.conversations.recordActivity(GENERAL, { lastReadTs: tsAt(2) });

    expect(await awaiting()).toEqual([]);
  });

  it('forgets a reply that was removed or pruned', async () => {
    await storeMessages(store.chat, [waitingAt(2), waitingAt(4, 3)]);
    await store.chat.messages.delete(messageIdAt(2));
    expect(await awaiting()).toEqual(['Správa 4']);

    await store.chat.messages.prune(sentAtOf(tsAt(60)));

    expect(await awaiting()).toEqual([]);
  });

  it('finds them through an index', () => {
    const { sql, params } = awaitingRepliesQuery(store.database.db, 10).toSQL();
    const plan = store.database.sqlite
      .prepare<unknown[], { detail: string }>(`explain query plan ${sql}`)
      .all(...params)
      .map(({ detail }) => detail)
      .join('\n');

    expect(plan).toContain('chat_messages_awaiting_idx (awaits_owner=?');
    expect(plan).not.toMatch(/SCAN chat_/);
  });
});
