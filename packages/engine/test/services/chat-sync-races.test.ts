import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteConversation,
  remoteMessage,
} from '../support/chat';

const list = (engine: ChatTestEngine, before: string | null = null, limit = 50) =>
  engine.services.messages.list({ conversationId: CHAT_CHANNEL_ID, before, limit });

describe('chat sync races', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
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

  it('takes an edit from a page that is older than a live reaction', async () => {
    const message = remoteMessage(minutesBefore(5));
    engine.provider.messages = [message];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages = [
      { ...message, text: 'upravená', editedAt: minutesBefore(1).toISOString() },
    ];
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

    expect((await list(engine)).messages).toMatchObject([
      { text: 'upravená', reactions: [{ name: 'eyes' }] },
    ]);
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
});
