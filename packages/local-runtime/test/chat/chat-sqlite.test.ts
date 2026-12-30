import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_INPUT,
  remoteMessage,
} from '@relay/engine/testing/chat';
import { createSqliteLocalStore, migrate, openDatabase } from '@relay/store-sqlite';
import { describe, expect, it } from 'vitest';
import { createChatHarness } from '../support/chat-runtime-harness';

const MINUTE = 60_000;

describe('chat over the SQLite store', () => {
  it('connects, syncs, sends, prunes and disconnects', async () => {
    const database = openDatabase(':memory:');
    migrate(database);
    const store = createSqliteLocalStore(database);
    const harness = createChatHarness({ repositories: store.chat });
    const { provider, runtime, time } = harness;
    const { connections, conversations, messages } = runtime.services;
    const root = remoteMessage(time.now(), {
      text: 'Pozri faktúru',
      reactions: [{ name: 'eyes', count: 1, memberIds: ['U1'] }],
    });
    provider.messages = [root];
    await runtime.start();
    await connections.connect(CHAT_INPUT);
    await time.advance(MINUTE);
    const quiet = harness.events.length;
    await runtime.services.messages.list({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 50,
    });
    await time.advance(MINUTE);
    const afterReread = harness.events.length;

    const sent = await messages.send({
      conversationId: CHAT_CHANNEL_ID,
      threadTs: root.ts,
      text: 'Vidím ju',
      alsoInChannel: false,
    });
    const page = await messages.list({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 50,
    });
    const thread = await messages.thread({ conversationId: CHAT_CHANNEL_ID, threadTs: root.ts });
    const { hits } = await messages.search({
      query: 'fakturu',
      connectionId: CHAT_CONNECTION_ID,
      limit: 10,
    });
    harness.power.emitSuspend();
    await time.advance(31 * 24 * 60 * MINUTE);
    provider.messages = [];
    harness.power.emitResume();
    await time.advance(MINUTE);
    const [aged] = await conversations.list();
    const expired = await store.chat.messages.latest(CHAT_CHANNEL_ID);
    await connections.disconnect({ id: CHAT_CONNECTION_ID });
    const left = await conversations.list();
    await runtime.close();
    store.close();

    expect(afterReread).toBe(quiet);
    expect(sent.status).toBe('sent');
    expect(page.messages).toMatchObject([
      { text: 'Pozri faktúru', replyCount: 1, reactions: [{ name: 'eyes', mine: true }] },
    ]);
    expect(thread.map(({ text }) => text)).toEqual(['Pozri faktúru', 'Vidím ju']);
    expect(hits).toHaveLength(1);
    expect(expired).toBeNull();
    expect(aged?.latest).toMatchObject({ ts: root.ts, text: '' });
    expect(left).toEqual([]);
    expect(harness.sink.records.filter(({ level }) => level === 'error')).toEqual([]);
  });
});
