import { beforeEach, describe, expect, it } from 'vitest';
import { CHAT_READ_DELAY_MS, ProviderError } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
  tsOf,
} from '../support/chat';

describe('chat read marks', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  const markRead = (minutes: number) =>
    engine.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: tsOf(minutesBefore(minutes)),
    });

  it('updates the store at once and tells the provider once after five seconds', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(-1)), remoteMessage(minutesBefore(-2))];
    engine.clock.advance(3 * 60_000);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    await markRead(-1);
    await markRead(-2);
    const [channel] = await engine.services.conversations.list();
    await engine.timers.advance(CHAT_READ_DELAY_MS - 1);
    const early = engine.provider.count('markRead');
    await engine.timers.advance(1);

    expect(channel).toMatchObject({ unreadCount: 0, lastReadTs: tsOf(minutesBefore(-2)) });
    expect(early).toBe(0);
    expect(engine.provider.requests('markRead')).toEqual([
      { externalId: 'C1', ts: tsOf(minutesBefore(-2)) },
    ]);
  });

  it('never moves the mark back', async () => {
    await markRead(1);
    await markRead(5);

    await engine.sync.release();

    expect(engine.provider.requests('markRead')).toEqual([
      { externalId: 'C1', ts: tsOf(minutesBefore(1)) },
    ]);
  });

  it('does not move back a mark that another client moved forward', async () => {
    await markRead(5);
    const later = tsOf(minutesBefore(1));
    engine.provider.directory = engine.provider.directory.map((entry) => ({
      ...entry,
      lastReadTs: later,
    }));
    await engine.sync.syncReadState(CHAT_CHANNEL_ID);

    await engine.timers.advance(CHAT_READ_DELAY_MS);

    expect(engine.provider.count('markRead')).toBe(0);
  });

  it('does not retry a report that was running when the engine stopped', async () => {
    let refuse: () => void = () => undefined;
    engine.provider.gates.set(
      'markRead',
      () =>
        new Promise((resolve) => {
          refuse = resolve;
        }),
    );
    engine.provider.failures.set('markRead', new ProviderError('Výpadok'));
    await markRead(1);
    await engine.timers.advance(CHAT_READ_DELAY_MS);
    await engine.sync.release();
    refuse();
    await engine.timers.advance(0);

    expect(engine.provider.count('markRead')).toBe(1);
    expect(engine.timers.size).toBe(0);
  });

  it('tries again later when the provider fails', async () => {
    engine.provider.failures.set('markRead', new ProviderError('Výpadok'));
    await markRead(1);
    await engine.timers.advance(CHAT_READ_DELAY_MS);
    engine.provider.failures.clear();
    await engine.timers.advance(CHAT_READ_DELAY_MS);

    expect(engine.provider.count('markRead')).toBe(2);
    expect(engine.timers.size).toBe(0);
  });
});
