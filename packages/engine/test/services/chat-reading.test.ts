import type { ChatMessagePage } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProviderError } from '../../src';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteMessage,
  tsOf,
} from '../support/chat';

const DAY = 24 * 60;

const list = (engine: ChatTestEngine, before: string | null = null, limit = 50) =>
  engine.services.messages.list({ conversationId: CHAT_CHANNEL_ID, before, limit });

const texts = (page: ChatMessagePage) => page.messages.map(({ text }) => text);

const channel = async (engine: ChatTestEngine) =>
  engine.repositories.conversations.findById(CHAT_CHANNEL_ID);

describe('chat reading', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  it('loads a conversation once and then serves it from the store', async () => {
    engine.provider.messages = [
      remoteMessage(minutesBefore(3), { text: 'prvá' }),
      remoteMessage(minutesBefore(2), { text: 'druhá' }),
    ];

    const first = await list(engine);
    const second = await list(engine);

    expect(texts(first)).toEqual(['prvá', 'druhá']);
    expect(first.messages[0]?.authorName).toBe('Boris');
    expect(first.nextBefore).toBeNull();
    expect(second).toEqual(first);
    expect(engine.provider.count('history')).toBe(1);
  });

  it('pages into older history and extends the stored range', async () => {
    engine.provider.messages = Array.from({ length: 180 }, (_, index) =>
      remoteMessage(minutesBefore(200 - index), { text: `m${String(index)}` }),
    );

    const newest = await list(engine, null, 100);
    const older = await list(engine, newest.nextBefore, 100);
    const calls = engine.provider.count('history');
    const again = await list(engine, newest.nextBefore, 100);

    expect(texts(newest)[0]).toBe('m80');
    expect(texts(older)[0]).toBe('m0');
    expect(older.messages).toHaveLength(80);
    expect(older.nextBefore).toBeNull();
    expect(again).toEqual(older);
    expect(engine.provider.count('history')).toBe(calls);
  });

  it('shows messages past the retention limit without storing them', async () => {
    engine.provider.messages = [
      remoteMessage(minutesBefore(40 * DAY), { text: 'stará' }),
      remoteMessage(minutesBefore(5), { text: 'nová' }),
    ];

    expect(texts(await list(engine))).toEqual(['stará', 'nová']);
    expect([...engine.repositories.tables.messages.values()].map(({ text }) => text)).toEqual([
      'nová',
    ]);
  });

  it('keeps the order of a quiet conversation without keeping its text', async () => {
    const sentAt = minutesBefore(40 * DAY);
    engine.provider.messages = [remoteMessage(sentAt, { text: 'tajné' })];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');

    expect((await channel(engine))?.latest).toEqual({
      authorName: 'Boris',
      text: '',
      ts: tsOf(sentAt),
      sentAt: sentAt.toISOString(),
    });
  });

  it('falls back to stored messages when older history cannot be loaded', async () => {
    engine.provider.messages = Array.from({ length: 101 }, (_, index) =>
      remoteMessage(minutesBefore(200 - index)),
    );
    await list(engine, null, 1);
    engine.provider.failures.set('history', new ProviderError('Výpadok'));
    const oldest = engine.provider.messages[4]?.ts ?? null;

    const page = await list(engine, oldest, 50);

    expect(page.messages).toHaveLength(3);
    expect(page.nextBefore).toBe(page.messages[0]?.ts);
  });

  it('counts unread messages after the last read one', async () => {
    engine.provider.directory = engine.provider.directory.map((entry) => ({
      ...entry,
      lastReadTs: tsOf(minutesBefore(10)),
    }));
    engine.provider.messages = [
      remoteMessage(minutesBefore(11)),
      remoteMessage(minutesBefore(9), { mentionsSelf: true }),
      remoteMessage(minutesBefore(8), { authorId: 'U1' }),
      remoteMessage(minutesBefore(7), { isSystem: true }),
      remoteMessage(minutesBefore(6)),
    ];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');

    expect(await channel(engine)).toMatchObject({ unreadCount: 2, mentionCount: 1 });
  });

  it('starts reading at the time of connecting when the provider knows no mark', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5))];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');

    expect(await channel(engine)).toMatchObject({ unreadCount: 0 });
  });

  it('catches up a gap over several pages', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(500), { text: 'pred výpadkom' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');
    engine.provider.messages.push(
      ...Array.from({ length: 230 }, (_, index) => remoteMessage(minutesBefore(400 - index))),
    );

    const calls = await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');

    expect(calls).toBe(3);
    expect(engine.repositories.tables.messages.size).toBe(231);
  });

  it('starts the gap again when a catch-up breaks in the middle', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(500))];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');
    engine.provider.messages.push(
      ...Array.from({ length: 150 }, (_, index) => remoteMessage(minutesBefore(400 - index))),
    );
    const controller = new AbortController();
    const applyBatch = engine.repositories.messages.applyBatch.bind(engine.repositories.messages);
    engine.repositories.messages.applyBatch = async (batch) => {
      await applyBatch(batch);
      controller.abort();
    };

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp', controller.signal);
    const partial = engine.repositories.tables.messages.size;
    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');

    expect(partial).toBe(101);
    expect(engine.repositories.tables.messages.size).toBe(151);
  });

  it('refreshes edits and removals in recent history', async () => {
    const kept = remoteMessage(minutesBefore(3), { text: 'pôvodná' });
    const removed = remoteMessage(minutesBefore(2), { text: 'zmazaná' });
    engine.provider.messages = [kept, removed, remoteMessage(minutesBefore(1), { text: 'tretia' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');
    engine.provider.messages = engine.provider.messages
      .filter((message) => message !== removed)
      .map((message) =>
        message === kept
          ? { ...kept, text: 'upravená', editedAt: minutesBefore(0).toISOString() }
          : message,
      );

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'refresh');

    expect(texts(await list(engine))).toEqual(['upravená', 'tretia']);
  });

  it('stays silent when a refresh finds nothing new', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(3))];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'catchUp');
    engine.events.clear();

    await engine.sync.syncConversation(CHAT_CHANNEL_ID, 'refresh');

    expect(engine.events.published).toEqual([]);
  });

  it('reads a thread from the provider and drops removed replies', async () => {
    const root = remoteMessage(minutesBefore(9), { text: 'koreň', replyCount: 2 });
    const reply = remoteMessage(minutesBefore(8), { text: 'odpoveď', threadTs: root.ts });
    const gone = remoteMessage(minutesBefore(7), { text: 'preč', threadTs: root.ts });
    engine.provider.messages = [root, reply, gone];
    const input = { conversationId: CHAT_CHANNEL_ID, threadTs: root.ts };
    await list(engine);
    const first = await engine.services.messages.thread(input);
    engine.provider.messages = [root, reply];
    engine.clock.advance(2 * 60_000);
    const second = await engine.services.messages.thread(input);

    expect(first.map(({ text }) => text)).toEqual(['koreň', 'odpoveď', 'preč']);
    expect(second.map(({ text }) => text)).toEqual(['koreň', 'odpoveď']);
    expect(await engine.repositories.messages.thread(CHAT_CHANNEL_ID, root.ts)).toHaveLength(2);
    expect(texts(await list(engine))).toEqual(['koreň']);
  });

  it('merges local and provider search and hides unlisted conversations', async () => {
    const stored = remoteMessage(minutesBefore(5), { text: 'Faktúra za november' });
    engine.provider.messages = [stored];
    await list(engine);
    const hit = {
      conversationName: 'iné',
      threadTs: null,
      authorId: 'U2',
      authorName: 'Boris',
      text: 'faktúra',
      permalink: 'https://acme.slack.test/p1',
    };
    const older = minutesBefore(60 * DAY);
    engine.provider.hits = [
      { ...hit, externalId: 'C1', ts: tsOf(older), sentAt: older.toISOString() },
      { ...hit, externalId: 'C9', ts: tsOf(older), sentAt: older.toISOString() },
    ];

    const hits = await engine.services.messages.search({
      query: 'faktura',
      connectionId: null,
      limit: 20,
    });

    expect(hits.map(({ messageId }) => messageId)).toEqual([
      messageIdOf(CHAT_CHANNEL_ID, stored.ts),
      messageIdOf(CHAT_CHANNEL_ID, tsOf(older)),
    ]);
  });

  it('reports a failed search only when nothing was found locally', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5), { text: 'faktúra' })];
    await list(engine);
    engine.provider.failures.set('search', new ProviderError('Výpadok'));
    const search = (query: string) =>
      engine.services.messages.search({ query, connectionId: CHAT_CONNECTION_ID, limit: 5 });

    expect(await search('faktúra')).toHaveLength(1);
    await expect(search('nenájdené')).rejects.toBeInstanceOf(ProviderError);
  });

  it('prunes texts older than 30 days', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5), { text: 'dnešná' })];
    await list(engine);
    engine.clock.advance(31 * DAY * 60_000);
    engine.events.clear();

    expect(await engine.sync.pruneExpired()).toBe(1);

    expect(engine.repositories.tables.messages.size).toBe(0);
    expect((await channel(engine))?.latest?.text).toBe('');
    expect(engine.events.published).toEqual([
      { type: 'conversation.changed', conversationId: CHAT_CHANNEL_ID },
    ]);
  });

  it('reads files through a short-lived cache and refuses external ones', async () => {
    const file = {
      id: 'F1',
      name: 'a.png',
      mimeType: 'image/png',
      sizeBytes: 3,
      isImage: true,
      externalUrl: null,
    };
    const message = remoteMessage(minutesBefore(5), {
      files: [file, { ...file, id: 'F2', externalUrl: 'https://drive.test/f2' }],
    });
    engine.provider.messages = [message];
    engine.provider.files.set('F1', { mimeType: 'image/png', bytes: new Uint8Array([1, 2, 3]) });
    await list(engine);
    const messageId = messageIdOf(CHAT_CHANNEL_ID, message.ts);

    await engine.services.files.read({ messageId, fileId: 'F1' });
    const cached = await engine.services.files.read({ messageId, fileId: 'F1' });
    const callsWithin = engine.provider.count('readFile');
    engine.clock.advance(11 * 60_000);
    await engine.services.files.read({ messageId, fileId: 'F1' });

    expect([...cached.bytes]).toEqual([1, 2, 3]);
    expect(callsWithin).toBe(1);
    expect(engine.provider.count('readFile')).toBe(2);
    await expect(engine.services.files.read({ messageId, fileId: 'F2' })).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(engine.services.files.read({ messageId, fileId: 'F3' })).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
