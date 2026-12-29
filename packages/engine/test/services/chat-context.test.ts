import { beforeEach, describe, expect, it } from 'vitest';
import { ProviderError } from '../../src';
import { MAX_FOLLOWING_REQUESTS } from '../../src/services/chat/messages/chat-following-history';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
  tsOf,
} from '../support/chat';

const HOUR = 60;
const DAY = 24 * HOUR;

describe('messages around a found one', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  const say = (count: number, ageOf: (index: number) => number) => {
    engine.provider.messages = Array.from({ length: count }, (_, index) =>
      remoteMessage(minutesBefore(ageOf(index)), { text: `m${String(index)}` }),
    );
  };

  const around = async (index: number, limit: number) => {
    const ts = engine.provider.messages[index]?.ts ?? '';
    const page = await engine.services.messages.around({
      conversationId: CHAT_CHANNEL_ID,
      ts,
      limit,
    });
    return { ...page, texts: page.messages.map(({ text }) => text) };
  };

  const newerRequests = () =>
    engine.provider
      .requests('history')
      .filter((request) => (request as { oldest: string | null }).oldest !== null);

  it('reads both sides from the store when it covers them', async () => {
    say(9, (index) => 100 - index);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const calls = engine.provider.count('history');

    const middle = await around(4, 2);
    const newest = await around(7, 3);

    expect(middle.texts).toEqual(['m3', 'm4', 'm5', 'm6']);
    expect(middle.nextBefore).toBe(engine.provider.messages[3]?.ts);
    expect(middle.hasNewer).toBe(true);
    expect(newest.texts).toEqual(['m5', 'm6', 'm7', 'm8']);
    expect(newest.hasNewer).toBe(false);
    expect(engine.provider.count('history')).toBe(calls);
  });

  it('loads a message far older than the stored history with what followed it', async () => {
    say(400, (index) => 400 * DAY - index * 20);
    engine.provider.messages.push(remoteMessage(minutesBefore(5), { text: 'dnes' }));
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    const page = await around(200, 10);

    expect(page.texts).toHaveLength(20);
    expect(page.texts[9]).toBe('m200');
    expect(page.texts[10]).toBe('m201');
    expect(page.hasNewer).toBe(true);
    expect(engine.repositories.tables.messages.size).toBe(1);
  });

  it('follows a quiet conversation over days and asks before background work', async () => {
    say(6, (index) => 200 * DAY - index * 2 * DAY);

    const page = await around(1, 3);

    expect(page.texts).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
    const newer = newerRequests();
    expect(newer.length).toBeGreaterThan(1);
    newer.forEach((request) => {
      expect(request).toMatchObject({ awaited: true });
    });
  });

  it('finds the next messages in a conversation too busy for one page', async () => {
    say(5_000, (index) => 200 * DAY - index / 60);

    const page = await around(1_000, 20);

    expect(page.texts.slice(19)).toEqual(
      Array.from({ length: 21 }, (_, index) => `m${String(1_000 + index)}`),
    );
    expect(page.hasNewer).toBe(true);
    expect(newerRequests().length).toBeLessThanOrEqual(MAX_FOLLOWING_REQUESTS);
  });

  it('finds a burst that follows a quiet half of a day', async () => {
    say(301, (index) => 200 * DAY - (index === 0 ? 0 : 11 * HOUR + index / 60));

    const page = await around(0, 20);

    expect(page.texts).toEqual(Array.from({ length: 21 }, (_, index) => `m${String(index)}`));
    expect(newerRequests().length).toBeLessThanOrEqual(MAX_FOLLOWING_REQUESTS);
  });

  it.each([
    { gap: 10, count: 3_000, requests: 3, title: 'ten quiet minutes' },
    { gap: 50, count: 8_000, requests: 5, title: 'most of a quiet hour' },
    { gap: 9 * HOUR, count: 6_000, requests: 11, title: 'a quiet night' },
    { gap: 9 * DAY, count: 3_000, requests: 15, title: 'a quiet week' },
  ])('finds a rush that follows $title', async ({ gap, count, requests }) => {
    say(count + 1, (index) => 200 * DAY - (index === 0 ? 0 : gap + (index - 1) / 60));

    const page = await around(0, 20);

    expect(page.texts).toEqual(Array.from({ length: 21 }, (_, index) => `m${String(index)}`));
    expect(page.hasNewer).toBe(true);
    expect(newerRequests().length).toBeLessThanOrEqual(requests);
  });

  it('keeps the messages between a found one and a later rush', async () => {
    say(3_002, (index) => 200 * DAY - (index < 2 ? index * 5 : 20 + index / 60));

    const page = await around(0, 20);

    expect(page.texts).toEqual(Array.from({ length: 21 }, (_, index) => `m${String(index)}`));
  });

  it('stops asking after a few requests', async () => {
    say(2, (index) => 200 * DAY - index);
    const history = engine.provider.history.bind(engine.provider);
    engine.provider.history = async (access, request) => {
      const page = await history(access, request);
      return request.oldest === null ? page : { ...page, hasMore: true };
    };

    const page = await around(0, 20);

    expect(page.texts).toEqual(['m0']);
    expect(page.hasNewer).toBe(true);
    expect(newerRequests().length).toBeLessThanOrEqual(MAX_FOLLOWING_REQUESTS);
  });

  it('fetches a found message that the store does not have yet', async () => {
    say(3, (index) => 100 - index);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages.push(remoteMessage(minutesBefore(1), { text: 'práve prišla' }));
    const calls = engine.provider.count('history');
    const states = await engine.repositories.syncStates.find(CHAT_CHANNEL_ID);

    const page = await around(3, 10);

    expect(page.texts).toEqual(['m0', 'm1', 'm2', 'práve prišla']);
    expect(page.hasNewer).toBe(true);
    expect(engine.provider.requests('history').slice(calls)).toMatchObject([{ limit: 1 }]);
    expect(await engine.repositories.syncStates.find(CHAT_CHANNEL_ID)).toEqual(states);
    expect(engine.repositories.tables.messages.size).toBe(3);
  });

  it('does not take a failed check for a deleted message', async () => {
    say(3, (index) => 100 - index);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const unknown = { conversationId: CHAT_CHANNEL_ID, ts: tsOf(minutesBefore(1)), limit: 10 };

    const gone = await engine.services.messages.around(unknown);
    expect(gone.messages).toHaveLength(3);
    expect(gone.hasNewer).toBe(false);

    engine.provider.failures.set('history', new ProviderError('Výpadok'));
    await expect(engine.services.messages.around(unknown)).rejects.toBeInstanceOf(ProviderError);
  });

  it('still shows the message when the newer ones cannot be loaded', async () => {
    say(4, (index) => 200 * DAY - index);
    const history = engine.provider.history.bind(engine.provider);
    engine.provider.history = (access, request) =>
      request.oldest === null
        ? history(access, request)
        : Promise.reject(new ProviderError('Výpadok'));

    const page = await around(1, 3);

    expect(page.texts).toEqual(['m0', 'm1']);
    expect(page.hasNewer).toBe(true);
  });
});
