import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildMessage,
  type ChatTestStore,
  countRows,
  createChatTestStore,
  FOREIGN,
  GENERAL,
  messageIdAt,
  RANDOM,
  sentAtOf,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('SqliteChatMessageRepository', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
  });

  afterEach(() => {
    store.database.close();
  });

  it('round-trips a full message and updates it in place', async () => {
    const { messages } = store.chat;
    const full = buildMessage(1, {
      threadTs: tsAt(0),
      authorAvatarUrl: 'https://a.example/b.png',
      editedAt: '2026-12-01T10:00:00.000Z',
      blocks: [
        { type: 'code', text: 'const a = 1;' },
        {
          type: 'paragraph',
          content: [{ type: 'member', memberId: 'U1', label: 'Alica' }],
        },
      ],
      reactions: [{ name: 'thumbsup::skin-tone-2', count: 1, mine: true, memberIds: ['U1'] }],
      files: [
        {
          id: 'F1',
          name: 'návrh.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 10,
          isImage: false,
          externalUrl: null,
        },
      ],
      replyCount: 2,
      latestReplyAt: '2026-12-01T10:00:00.000Z',
      alsoInChannel: true,
      mentionsSelf: true,
    });
    await storeMessages(store.chat, [full]);
    expect(await messages.findById(full.id)).toEqual(full);

    const edited = { ...full, text: 'Upravené', reactions: [], mentionsSelf: false };
    await storeMessages(store.chat, [edited]);

    expect(await messages.findById(full.id)).toEqual(edited);
    expect(countRows(store.database, 'chat_messages')).toBe(1);
  });

  it('writes messages, removals and the sync state together', async () => {
    const { messages, syncStates } = store.chat;
    const foreign = buildMessage(1, { conversationId: FOREIGN });
    await storeMessages(store.chat, [buildMessage(1), buildMessage(2)]);
    await storeMessages(store.chat, [foreign], FOREIGN);
    const syncState = {
      conversationId: GENERAL,
      newestTs: tsAt(3),
      oldestTs: tsAt(2),
      historyComplete: true,
      syncedAt: '2026-12-01T09:00:00.000Z',
    };

    await messages.applyBatch({
      conversationId: GENERAL,
      messages: [buildMessage(3)],
      removedIds: [messageIdAt(1), foreign.id],
      syncState,
    });

    const page = await messages.page({ conversationId: GENERAL, before: null, limit: 10 });
    expect(page.messages.map(({ ts }) => ts)).toEqual([tsAt(2), tsAt(3)]);
    expect(await messages.findById(foreign.id)).toEqual(foreign);
    expect(await syncStates.find(GENERAL)).toEqual(syncState);
  });

  it('stores nothing of a batch that fails', async () => {
    const { messages, syncStates } = store.chat;
    await storeMessages(store.chat, [buildMessage(1)]);

    await expect(
      messages.applyBatch({
        conversationId: GENERAL,
        messages: [buildMessage(1, { text: 'Zmenené' }), buildMessage(2, { sentAt: 'včera' })],
        removedIds: [],
        syncState: {
          conversationId: GENERAL,
          newestTs: tsAt(2),
          oldestTs: null,
          historyComplete: false,
          syncedAt: 'x',
        },
      }),
    ).rejects.toMatchObject({ name: 'ValidationError' });

    expect(await messages.findById(messageIdAt(1))).toEqual(buildMessage(1));
    expect(countRows(store.database, 'chat_messages')).toBe(1);
    expect(countRows(store.database, 'chat_messages_fts')).toBe(1);
    expect(await syncStates.find(GENERAL)).toBeNull();
  });

  it('refuses a batch with a message of another or an unknown conversation', async () => {
    await expect(
      storeMessages(store.chat, [buildMessage(1, { conversationId: RANDOM })]),
    ).rejects.toMatchObject({ name: 'ValidationError' });

    await store.chat.conversations.deleteWithMessages(RANDOM);
    await expect(
      storeMessages(store.chat, [buildMessage(1, { conversationId: RANDOM })], RANDOM),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    expect(countRows(store.database, 'chat_messages')).toBe(0);
  });

  it('refuses a message whose id names another conversation or ts', async () => {
    const { messages } = store.chat;
    const foreign = buildMessage(1, { conversationId: FOREIGN });
    await storeMessages(store.chat, [foreign], FOREIGN);

    await expect(
      storeMessages(store.chat, [buildMessage(1, { id: foreign.id })]),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    await expect(
      storeMessages(store.chat, [buildMessage(1, { id: messageIdAt(2) })]),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    expect(await messages.findById(foreign.id)).toEqual(foreign);
    expect(countRows(store.database, 'chat_messages')).toBe(1);
  });

  it('pages backwards by ts and returns each page oldest first', async () => {
    const { messages } = store.chat;
    await storeMessages(
      store.chat,
      [5, 3, 1, 4, 2].map((offset) => buildMessage(offset)),
    );

    const first = await messages.page({ conversationId: GENERAL, before: null, limit: 2 });
    const second = await messages.page({
      conversationId: GENERAL,
      before: first.nextBefore,
      limit: 3,
    });

    expect(first.messages.map(({ ts }) => ts)).toEqual([tsAt(4), tsAt(5)]);
    expect(first.nextBefore).toBe(tsAt(4));
    expect(second.messages.map(({ ts }) => ts)).toEqual([tsAt(1), tsAt(2), tsAt(3)]);
    expect(second.nextBefore).toBeNull();
    expect(await messages.page({ conversationId: RANDOM, before: null, limit: 2 })).toEqual({
      messages: [],
      nextBefore: null,
    });
    await expect(
      messages.page({ conversationId: GENERAL, before: null, limit: 0 }),
    ).rejects.toMatchObject({ name: 'ValidationError' });
  });

  it('keeps messages that differ only in the last digit of ts apart', async () => {
    const { messages } = store.chat;
    const earlier = '1796112000.123456';
    const later = '1796112000.123457';
    await storeMessages(store.chat, [
      buildMessage(0, { ts: later }),
      buildMessage(0, { ts: earlier }),
    ]);

    const page = await messages.page({ conversationId: GENERAL, before: later, limit: 5 });
    const counts = await messages.countUnread(GENERAL, earlier);

    expect(page.messages.map(({ ts }) => ts)).toEqual([earlier]);
    expect(counts.unreadCount).toBe(1);
  });

  it('separates thread replies from the channel', async () => {
    const { messages } = store.chat;
    const root = buildMessage(1, { threadTs: tsAt(1), replyCount: 2 });
    const reply = buildMessage(3, { threadTs: tsAt(1) });
    const broadcast = buildMessage(2, { threadTs: tsAt(1), alsoInChannel: true });
    await storeMessages(store.chat, [reply, broadcast, root, buildMessage(0)]);

    const page = await messages.page({ conversationId: GENERAL, before: null, limit: 10 });

    expect(page.messages.map(({ ts }) => ts)).toEqual([tsAt(0), tsAt(1), tsAt(2)]);
    expect(await messages.thread(GENERAL, tsAt(1))).toEqual([root, broadcast, reply]);
    expect(await messages.thread(GENERAL, tsAt(0))).toEqual([buildMessage(0)]);
    expect(await messages.thread(RANDOM, tsAt(1))).toEqual([]);
    expect(await messages.latest(GENERAL)).toEqual(broadcast);
    expect(await messages.latest(RANDOM)).toBeNull();
  });

  it('counts unread messages and mentions the way the channel shows them', async () => {
    const { messages } = store.chat;
    await storeMessages(store.chat, [
      buildMessage(1, { mentionsSelf: true }),
      buildMessage(2),
      buildMessage(3, { mentionsSelf: true }),
      buildMessage(4, { isOwn: true, mentionsSelf: true }),
      buildMessage(5, { isSystem: true }),
      buildMessage(6, { threadTs: tsAt(1), mentionsSelf: true }),
      buildMessage(7, { threadTs: tsAt(1), alsoInChannel: true }),
    ]);

    expect(await messages.countUnread(GENERAL, tsAt(1))).toEqual({
      unreadCount: 3,
      mentionCount: 1,
    });
    expect(await messages.countUnread(GENERAL, null)).toEqual({ unreadCount: 4, mentionCount: 2 });
    expect(await messages.countUnread(GENERAL, tsAt(7))).toEqual({
      unreadCount: 0,
      mentionCount: 0,
    });
  });

  it('deletes one message', async () => {
    const { messages } = store.chat;
    await storeMessages(store.chat, [buildMessage(1)]);

    expect(await messages.delete(messageIdAt(1))).toBe(true);
    expect(await messages.delete(messageIdAt(1))).toBe(false);
    expect(countRows(store.database, 'chat_messages_fts')).toBe(0);
  });

  it('prunes old messages in chunks and drops the text of old previews', async () => {
    const { conversations, messages } = store.chat;
    await storeMessages(
      store.chat,
      Array.from({ length: 1_001 }, (_, offset) => buildMessage(offset)),
    );
    await storeMessages(
      store.chat,
      [
        buildMessage(1, { conversationId: RANDOM }),
        buildMessage(1_000, { conversationId: RANDOM }),
      ],
      RANDOM,
    );
    const latestAt = (offset: number) => ({
      authorName: 'Bob',
      text: 'Tajné',
      ts: tsAt(offset),
      sentAt: sentAtOf(tsAt(offset)),
    });
    await conversations.recordActivity(GENERAL, { latest: latestAt(999) });
    await conversations.recordActivity(RANDOM, { latest: latestAt(1_000) });

    const removed = await messages.prune(sentAtOf(tsAt(1_000)).replace('Z', '+00:00'));

    expect(removed).toBe(1_001);
    expect(countRows(store.database, 'chat_messages')).toBe(2);
    expect(countRows(store.database, 'chat_messages_fts')).toBe(2);
    expect((await conversations.findById(GENERAL))?.latest).toEqual({ ...latestAt(999), text: '' });
    expect((await conversations.findById(RANDOM))?.latest).toEqual(latestAt(1_000));
    expect(await messages.prune(sentAtOf(tsAt(1_000)))).toBe(0);
  });

  it('leaves no expired preview behind when activity is recorded during pruning', async () => {
    const { conversations, messages } = store.chat;
    await storeMessages(
      store.chat,
      Array.from({ length: 501 }, (_, offset) => buildMessage(offset)),
    );
    const latest = { authorName: 'Bob', text: 'Tajné', ts: tsAt(1), sentAt: sentAtOf(tsAt(1)) };

    await Promise.all([
      messages.prune(sentAtOf(tsAt(600))),
      conversations.recordActivity(GENERAL, { latest }),
    ]);

    expect(countRows(store.database, 'chat_messages')).toBe(0);
    expect((await conversations.findById(GENERAL))?.latest).toEqual({
      ...latest,
      text: '',
    });
  });
});
