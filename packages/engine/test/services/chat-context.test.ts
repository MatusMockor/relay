import { beforeEach, describe, expect, it } from 'vitest';
import { ProviderError } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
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
    const newer = engine.provider
      .requests('history')
      .filter((request) => (request as { oldest: string | null }).oldest !== null);
    expect(newer.length).toBeGreaterThan(1);
    newer.forEach((request) => {
      expect(request).toMatchObject({ awaited: true });
    });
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
