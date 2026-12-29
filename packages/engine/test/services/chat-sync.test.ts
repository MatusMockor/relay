import type { ChatMessagePage } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProviderError } from '../../src';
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

const list = (engine: ChatTestEngine, before: string | null = null, limit = 50) =>
  engine.services.messages.list({ conversationId: CHAT_CHANNEL_ID, before, limit });

const texts = (page: ChatMessagePage) => page.messages.map(({ text }) => text);

const channel = async (engine: ChatTestEngine) =>
  engine.repositories.conversations.findById(CHAT_CHANNEL_ID);

describe('chat sync', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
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

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await channel(engine)).toMatchObject({ unreadCount: 2, mentionCount: 1 });
  });

  it('starts reading at the time of connecting when the provider knows no mark', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5))];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await channel(engine)).toMatchObject({ unreadCount: 0 });
  });

  it('catches up a gap over several pages', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(500), { text: 'pred výpadkom' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages.push(
      ...Array.from({ length: 230 }, (_, index) => remoteMessage(minutesBefore(400 - index))),
    );

    const calls = await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(calls).toBe(3);
    expect(engine.repositories.tables.messages.size).toBe(231);
  });

  it('starts the gap again when a catch-up breaks in the middle', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(500))];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages.push(
      ...Array.from({ length: 150 }, (_, index) => remoteMessage(minutesBefore(400 - index))),
    );
    const controller = new AbortController();
    const before = engine.provider.count('history');
    engine.provider.gates.set('history', () => {
      if (engine.provider.count('history') === before + 2) {
        controller.abort();
      }
      return Promise.resolve();
    });

    await expect(
      engine.sync.syncConversation(CHAT_CHANNEL_ID, controller.signal),
    ).rejects.toBeInstanceOf(ProviderError);
    const partial = engine.repositories.tables.messages.size;
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(partial).toBe(101);
    expect(engine.repositories.tables.messages.size).toBe(151);
  });

  it('refreshes edits and removals in recent history', async () => {
    const kept = remoteMessage(minutesBefore(3), { text: 'pôvodná' });
    const removed = remoteMessage(minutesBefore(2), { text: 'zmazaná' });
    engine.provider.messages = [kept, removed, remoteMessage(minutesBefore(1), { text: 'tretia' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages = engine.provider.messages
      .filter((message) => message !== removed)
      .map((message) =>
        message === kept
          ? { ...kept, text: 'upravená', editedAt: minutesBefore(0).toISOString() }
          : message,
      );

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(texts(await list(engine))).toEqual(['upravená', 'tretia']);
  });

  it('notices that the newest message was removed', async () => {
    const kept = remoteMessage(minutesBefore(5), { text: 'ostala' });
    engine.provider.messages = [kept, remoteMessage(minutesBefore(4), { text: 'zmazaná' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages = [kept];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(texts(await list(engine))).toEqual(['ostala']);
  });

  it('keeps a message that was just sent when a refresh does not list it yet', async () => {
    await list(engine);
    const sent = remoteMessage(minutesBefore(0), { text: 'čerstvá', authorId: 'U1' });
    await engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'message',
      change: 'created',
      message: sent,
    });

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(texts(await list(engine))).toEqual(['čerstvá']);
  });

  it('bounds background reads and leaves reads for the owner unbounded', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5))];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const background = engine.provider.requests('history').splice(0);
    await engine.services.messages.list({
      conversationId: CHAT_DIRECT_ID,
      before: null,
      limit: 50,
    });

    expect(background).toHaveLength(3);
    background.forEach((request) => {
      expect(request).toMatchObject({
        oldest: expect.stringMatching(/^\d{10}\.\d{6}$/) as unknown,
      });
    });
    expect(engine.provider.requests('history').at(-1)).toMatchObject({ oldest: null });
  });

  it('refreshes across a gap that ends with live messages', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(300), { text: 'stará' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const live = remoteMessage(minutesBefore(2), { text: 'živá' });
    engine.provider.messages.push(remoteMessage(minutesBefore(100), { text: 'zmeškaná' }), live);
    await engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'message',
      change: 'created',
      message: live,
    });

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(texts(await list(engine))).toEqual(['stará', 'zmeškaná', 'živá']);
  });

  it('keeps the read mark when the directory does not know it', async () => {
    const known = tsOf(minutesBefore(10));
    const listed = engine.provider.directory;
    engine.provider.directory = listed.map((entry) => ({ ...entry, lastReadTs: known }));
    await engine.sync.syncReadState(CHAT_CHANNEL_ID);
    engine.provider.directory = listed;

    await engine.sync.syncConversations(CHAT_CONNECTION_ID);
    await engine.sync.syncReadState(CHAT_CHANNEL_ID);

    expect(await channel(engine)).toMatchObject({ lastReadTs: known });
  });

  it('stays silent when a refresh finds nothing new', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(3))];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.events.clear();

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(engine.events.published).toEqual([]);
  });

  it('fetches everything again after two first reads overlap', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(500), { text: 'prvá' })];
    let interrupted = false;
    engine.provider.gates.set('history', async () => {
      if (interrupted) {
        return;
      }
      interrupted = true;
      await list(engine);
      engine.provider.messages.push(
        ...Array.from({ length: 250 }, (_, index) => remoteMessage(minutesBefore(400 - index))),
      );
    });

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(engine.repositories.tables.messages.size).toBe(251);
  });

  it('keeps a live reaction that is newer than the requested page', async () => {
    const message = remoteMessage(minutesBefore(5));
    engine.provider.messages = [message];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.gates.set('history', () =>
      engine.sync.applyLive(CHAT_CONNECTION_ID, {
        type: 'reaction',
        externalId: 'C1',
        ts: message.ts,
        name: 'eyes',
        memberId: 'U2',
        active: true,
      }),
    );

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect((await list(engine)).messages[0]?.reactions).toHaveLength(1);
  });

  it('keeps a conversation that appeared while the directory was loading', async () => {
    const listed = engine.provider.directory;
    engine.provider.gates.set('conversations', async () => {
      engine.provider.directory = [
        ...listed,
        remoteConversation({ externalId: 'D7', kind: 'direct', name: 'U2', memberId: 'U2' }),
      ];
      await engine.sync.applyLive(CHAT_CONNECTION_ID, {
        type: 'message',
        change: 'created',
        message: remoteMessage(minutesBefore(0), { externalId: 'D7' }),
      });
      engine.provider.directory = listed;
    });

    await engine.sync.syncConversations(CHAT_CONNECTION_ID);

    expect(await engine.services.conversations.list()).toHaveLength(3);
    expect(engine.repositories.tables.messages.size).toBe(1);
  });

  it('learns the read mark later when the first lookup fails', async () => {
    const known = tsOf(minutesBefore(10));
    engine.provider.directory = engine.provider.directory.map((entry) => ({
      ...entry,
      lastReadTs: known,
    }));
    engine.provider.messages = [remoteMessage(minutesBefore(5))];
    engine.provider.failures.set('conversation', new ProviderError('Výpadok'));
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.failures.clear();

    await engine.sync.syncReadState(CHAT_CHANNEL_ID);

    expect(await channel(engine)).toMatchObject({ lastReadTs: known, unreadCount: 1 });
  });
});
