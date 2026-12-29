import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildMessage,
  type ChatTestStore,
  createChatTestStore,
  GENERAL,
  RANDOM,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('reading chat messages by ts', () => {
  let store: ChatTestStore;

  beforeEach(async () => {
    store = await createChatTestStore();
  });

  afterEach(() => {
    store.database.close();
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

  it('reads what followed a message in the channel', async () => {
    const { messages } = store.chat;
    await storeMessages(store.chat, [
      ...[5, 3, 1, 4].map((offset) => buildMessage(offset)),
      buildMessage(2, { threadTs: tsAt(1) }),
    ]);
    const following = async (after: string, limit: number) =>
      (await messages.following({ conversationId: GENERAL, after, limit })).map(({ ts }) => ts);

    expect(await following(tsAt(1), 2)).toEqual([tsAt(3), tsAt(4)]);
    expect(await following(tsAt(4), 10)).toEqual([tsAt(5)]);
    expect(await following(tsAt(5), 10)).toEqual([]);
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
});
