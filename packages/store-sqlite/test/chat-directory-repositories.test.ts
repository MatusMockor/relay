import type { ChatMember } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildConnection,
  buildEntry,
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  countRows,
  createChatTestStore,
  FOREIGN,
  GENERAL,
  OTHER_CONNECTION,
  RANDOM,
  sentAtOf,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

const CHAT_TABLES = [
  'chat_connections',
  'chat_conversations',
  'chat_messages',
  'chat_messages_fts',
  'chat_members',
  'chat_emoji',
  'chat_sync_states',
  'chat_thread_reads',
] as const;

const member = (id: string, overrides: Partial<ChatMember> = {}): ChatMember => ({
  id,
  connectionId: CONNECTION,
  displayName: `Člen ${id}`,
  avatarUrl: null,
  isBot: false,
  isSelf: false,
  ...overrides,
});

const syncState = (conversationId = GENERAL) => ({
  conversationId,
  newestTs: tsAt(9),
  oldestTs: tsAt(1),
  historyComplete: false,
  syncedAt: '2026-12-01T09:00:00.000Z',
});

const latestAt = (offset: number) => ({
  authorName: 'Bob',
  text: 'Ahoj',
  ts: tsAt(offset),
  sentAt: sentAtOf(tsAt(offset)),
});

let store: ChatTestStore;

beforeEach(async () => {
  store = await createChatTestStore();
});

afterEach(() => {
  store.database.close();
});

describe('SqliteChatConnectionRepository', () => {
  it('lists connections by creation time and updates one in place', async () => {
    const { connections } = store.chat;
    const saved = await connections.save(
      buildConnection(CONNECTION, { workspaceName: 'Nová', createdAt: '2030-01-01T00:00:00.000Z' }),
    );

    expect(saved).toEqual(buildConnection(CONNECTION, { workspaceName: 'Nová' }));
    expect((await connections.list()).map(({ id }) => id)).toEqual([CONNECTION, OTHER_CONNECTION]);
    expect(await connections.findById(CONNECTION)).toEqual(saved);
  });

  it('records the status and changes only the given preferences', async () => {
    const { connections } = store.chat;
    const status = { status: 'error', lastError: 'Token je neplatný.', updatedAt: 'a' } as const;

    expect(await connections.recordStatus(CONNECTION, status)).toMatchObject(status);
    expect(
      await connections.updatePreferences(CONNECTION, { agentAccess: true, updatedAt: 'b' }),
    ).toEqual(
      buildConnection(CONNECTION, {
        status: 'error',
        lastError: 'Token je neplatný.',
        agentAccess: true,
        updatedAt: 'b',
      }),
    );
    await connections.deleteWithData(OTHER_CONNECTION);
    expect(await connections.recordStatus(OTHER_CONNECTION, status)).toBeNull();
    expect(await connections.findById(OTHER_CONNECTION)).toBeNull();
  });

  it('deletes everything a removed connection stored and nothing of the others', async () => {
    const { chat, database } = store;
    for (const [connectionId, conversationId] of [
      [CONNECTION, GENERAL],
      [OTHER_CONNECTION, FOREIGN],
    ] as const) {
      await storeMessages(chat, [buildMessage(1, { conversationId })], conversationId);
      await chat.members.upsertAll([member('U2', { connectionId })]);
      await chat.emoji.replaceAll(connectionId, [
        { connectionId, name: 'party', url: 'https://emoji.example/p.png' },
      ]);
      await chat.syncStates.save(syncState(conversationId));
      await chat.threadReads.advance(conversationId, new Map([[tsAt(1), tsAt(2)]]));
    }

    expect(await chat.connections.deleteWithData(CONNECTION)).toBe(true);
    expect(await chat.connections.deleteWithData(CONNECTION)).toBe(false);

    expect(CHAT_TABLES.map((table) => [table, countRows(database, table)])).toEqual(
      CHAT_TABLES.map((table) => [table, 1]),
    );
    expect(await chat.messages.findById(buildMessage(1, { conversationId: FOREIGN }).id)).toEqual(
      buildMessage(1, { conversationId: FOREIGN }),
    );
  });
});

describe('SqliteChatConversationRepository', () => {
  it('lists the newest conversations first and the silent ones last', async () => {
    const { conversations } = store.chat;
    await conversations.recordActivity(RANDOM, { latest: latestAt(5) });
    await conversations.recordActivity(FOREIGN, { latest: latestAt(9) });

    expect((await conversations.list()).map(({ id }) => id)).toEqual([FOREIGN, RANDOM, GENERAL]);
    expect((await conversations.listByConnection(CONNECTION)).map(({ id }) => id)).toEqual([
      RANDOM,
      GENERAL,
    ]);
  });

  it('changes only the given activity and clears it with null', async () => {
    const { conversations } = store.chat;
    await conversations.recordActivity(GENERAL, {
      lastReadTs: tsAt(1),
      latest: latestAt(5),
      unreadCount: 4,
      mentionCount: 2,
    });

    expect(await conversations.recordActivity(GENERAL, { unreadCount: 0 })).toMatchObject({
      lastReadTs: tsAt(1),
      latest: latestAt(5),
      unreadCount: 0,
      mentionCount: 2,
    });
    expect(await conversations.recordActivity(GENERAL, {})).toMatchObject({ mentionCount: 2 });
    expect(
      await conversations.recordActivity(GENERAL, { latest: null, lastReadTs: null }),
    ).toMatchObject({ latest: null, lastReadTs: null, mentionCount: 2 });
  });

  it('replaces the directory, keeps the state of known ones and drops missing ones', async () => {
    const { chat, database } = store;
    await chat.conversations.setVisible(GENERAL, true);
    await chat.conversations.recordActivity(GENERAL, { unreadCount: 3 });
    await storeMessages(chat, [buildMessage(1, { conversationId: RANDOM })], RANDOM);

    await chat.conversations.replaceDirectory(CONNECTION, [
      buildEntry(GENERAL, CONNECTION, { name: 'všeobecné', archived: true }),
    ]);

    expect(await chat.conversations.listByConnection(CONNECTION)).toEqual([
      {
        ...buildEntry(GENERAL, CONNECTION, { name: 'všeobecné', archived: true }),
        visible: true,
        lastReadTs: null,
        latest: null,
        unreadCount: 3,
        mentionCount: 0,
      },
    ]);
    expect(countRows(database, 'chat_messages')).toBe(0);
    expect(await chat.conversations.findById(FOREIGN)).not.toBeNull();
  });

  it('refuses a directory with a conversation of another connection', async () => {
    const { conversations } = store.chat;

    await expect(
      conversations.replaceDirectory(CONNECTION, [buildEntry(FOREIGN, OTHER_CONNECTION)]),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    expect(await conversations.listByConnection(CONNECTION)).toHaveLength(2);
  });

  it('refuses an entry whose id names another connection', async () => {
    const { conversations } = store.chat;
    const forged = buildEntry(FOREIGN, CONNECTION, { name: 'podvrh' });

    await expect(conversations.upsert(forged)).rejects.toMatchObject({ name: 'ValidationError' });
    await expect(conversations.replaceDirectory(CONNECTION, [forged])).rejects.toMatchObject({
      name: 'ValidationError',
    });
    expect(await conversations.listByConnection(CONNECTION)).toHaveLength(2);
    expect((await conversations.findById(FOREIGN))?.name).toBe('general');
  });

  it('deletes a conversation with its messages and sync state', async () => {
    const { chat, database } = store;
    await storeMessages(chat, [buildMessage(1)]);
    await chat.syncStates.save(syncState());

    expect(await chat.conversations.deleteWithMessages(GENERAL)).toBe(true);
    expect(await chat.conversations.deleteWithMessages(GENERAL)).toBe(false);
    expect(countRows(database, 'chat_messages_fts')).toBe(0);
    expect(await chat.syncStates.find(GENERAL)).toBeNull();
    expect(await chat.conversations.setVisible(GENERAL, true)).toBeNull();
  });
});

describe('chat members, emoji and sync states', () => {
  it('upserts members in bulk per connection', async () => {
    const { members } = store.chat;
    const crowd = Array.from({ length: 250 }, (_, index) => member(`M${String(index)}`));
    await members.upsertAll(crowd);
    await members.upsertAll([
      member('M7', { displayName: 'Žofia', avatarUrl: 'https://a.example/z.png' }),
      member('M7', { connectionId: OTHER_CONNECTION }),
    ]);
    await members.upsertAll([member('M8', { displayName: 'Prvá' }), member('M8')]);
    await members.upsertAll([]);

    expect(await members.listByConnection(CONNECTION)).toHaveLength(250);
    expect(await members.findById(CONNECTION, 'M7')).toEqual(
      member('M7', { displayName: 'Žofia', avatarUrl: 'https://a.example/z.png' }),
    );
    expect(await members.findById(CONNECTION, 'M8')).toEqual(member('M8'));
    expect(await members.findById(OTHER_CONNECTION, 'M7')).toEqual(
      member('M7', { connectionId: OTHER_CONNECTION }),
    );
    expect(await members.findById(CONNECTION, 'missing')).toBeNull();
  });

  it('replaces the custom emoji of one connection', async () => {
    const { emoji } = store.chat;
    const custom = (name: string, connectionId = CONNECTION) => ({
      connectionId,
      name,
      url: `https://emoji.example/${name}.png`,
    });
    await emoji.replaceAll(CONNECTION, [custom('old'), custom('party')]);
    await emoji.replaceAll(OTHER_CONNECTION, [custom('old', OTHER_CONNECTION)]);

    const outdated = { ...custom('nove'), url: 'https://emoji.example/stare.png' };
    await emoji.replaceAll(CONNECTION, [outdated, custom('party'), custom('nove')]);

    expect(await emoji.listByConnection(CONNECTION)).toEqual([custom('nove'), custom('party')]);
    expect(await emoji.listByConnection(OTHER_CONNECTION)).toHaveLength(1);
    await expect(
      emoji.replaceAll(CONNECTION, [custom('cudzie', OTHER_CONNECTION)]),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    expect(await emoji.listByConnection(CONNECTION)).toHaveLength(2);
  });

  it('saves, lists and deletes sync states', async () => {
    const { syncStates } = store.chat;
    await syncStates.save(syncState());
    await syncStates.save({ ...syncState(), oldestTs: null, historyComplete: true });
    await syncStates.save(syncState(FOREIGN));

    expect(await syncStates.listByConnection(CONNECTION)).toEqual([
      { ...syncState(), oldestTs: null, historyComplete: true },
    ]);
    await syncStates.delete(GENERAL);
    expect(await syncStates.find(GENERAL)).toBeNull();
    expect(await syncStates.find(FOREIGN)).toEqual(syncState(FOREIGN));
  });
});
