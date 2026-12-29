import type { ChatTs } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteMessage,
} from '../support/chat';

describe('chat over unreadable messages', () => {
  let engine: ChatTestEngine;

  const catchUp = () => engine.sync.syncConversation(CHAT_CHANNEL_ID);

  const cursor = async () =>
    (await engine.repositories.syncStates.find(CHAT_CHANNEL_ID))?.newestTs ?? null;

  const storedTexts = async (): Promise<string[]> => {
    const page = await engine.repositories.messages.page({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 100,
    });
    return page.messages.map(({ text }) => text);
  };

  const say = (minutes: number, text: string): ChatTs => {
    const message = remoteMessage(minutesBefore(minutes), { text });
    engine.provider.messages.push(message);
    return message.ts;
  };

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  it('holds the cursor before a gap and fills the gap once it can be read', async () => {
    const start = say(50, 'začiatok');
    await catchUp();
    const broken = say(40, 'pokazená');
    const newest = say(30, 'posledná');
    engine.provider.unreadable.add(broken);

    await catchUp();
    expect(await storedTexts()).toEqual(['začiatok', 'posledná']);
    expect(await cursor()).toBe(start);

    engine.provider.unreadable.clear();
    await catchUp();
    expect(await storedTexts()).toEqual(['začiatok', 'pokazená', 'posledná']);
    expect(await cursor()).toBe(newest);
  });

  it('holds the cursor when the very first page has a gap', async () => {
    say(50, 'začiatok');
    const broken = say(40, 'pokazená');
    say(30, 'posledná');
    engine.provider.unreadable.add(broken);
    await catchUp();

    engine.provider.unreadable.clear();
    await catchUp();

    expect(await storedTexts()).toEqual(['začiatok', 'pokazená', 'posledná']);
  });

  it('reads the oldest message of the first page once it becomes readable', async () => {
    const oldest = say(50, 'najstaršia');
    say(40, 'druhá');
    engine.provider.unreadable.add(oldest);
    await catchUp();
    engine.provider.unreadable.clear();
    await catchUp();

    const page = await engine.services.messages.list({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 50,
    });

    expect(page.messages.map(({ text }) => text)).toEqual(['najstaršia', 'druhá']);
  });

  it('moves on after a few tries when a message stays unreadable', async () => {
    say(50, 'začiatok');
    await catchUp();
    engine.provider.unreadable.add(say(40, 'pokazená'));
    const newest = say(30, 'posledná');

    await catchUp();
    await catchUp();
    await catchUp();
    expect(await cursor()).not.toBe(newest);
    await catchUp();

    expect(await cursor()).toBe(newest);
    const latest = say(20, 'ďalšia');
    await catchUp();
    expect(await storedTexts()).toEqual(['začiatok', 'posledná', 'ďalšia']);
    await catchUp();
    await catchUp();
    await catchUp();
    expect(await cursor()).toBe(latest);
  });

  it('does not take an unreadable message for a removed one', async () => {
    const first = say(50, 'prvá');
    const second = say(40, 'druhá');
    await catchUp();
    engine.provider.unreadable.add(second);

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await storedTexts()).toEqual(['prvá', 'druhá']);
    expect(first < second).toBe(true);
  });

  it('does not drop an unreadable reply from a stored thread', async () => {
    const root = remoteMessage(minutesBefore(50), { text: 'otázka' });
    const reply = remoteMessage(minutesBefore(40), { text: 'odpoveď', threadTs: root.ts });
    engine.provider.messages = [root, reply];
    const input = { conversationId: CHAT_CHANNEL_ID, threadTs: root.ts };
    await engine.services.messages.thread(input);
    engine.provider.unreadable.add(reply.ts);
    engine.clock.advance(120_000);

    await engine.services.messages.thread(input);

    const stored = await engine.repositories.messages.thread(CHAT_CHANNEL_ID, root.ts);
    expect(stored.map(({ text }) => text)).toEqual(['otázka', 'odpoveď']);
  });

  it('reads older history again when it had a gap', async () => {
    const messages = Array.from({ length: 130 }, (_, index) =>
      remoteMessage(minutesBefore(500 - index), { text: `správa ${String(index)}` }),
    );
    engine.provider.messages = messages;
    await catchUp();
    engine.provider.unreadable.add(messages[10]?.ts ?? '');
    const everything = { conversationId: CHAT_CHANNEL_ID, before: null, limit: 130 };

    const partial = await engine.services.messages.list(everything);
    engine.provider.unreadable.clear();
    const full = await engine.services.messages.list(everything);

    expect(partial.messages).toHaveLength(129);
    expect(full.messages).toHaveLength(130);
  });

  it('keeps an own message when an unreadable page cannot confirm its removal', async () => {
    const own = remoteMessage(minutesBefore(5), { authorId: 'U1' });
    engine.provider.messages = [own];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.unreadable.add(own.ts);
    engine.provider.failures.set('remove', new NotFoundError('Slack', 'message_not_found'));
    const messageId = messageIdOf(CHAT_CHANNEL_ID, own.ts);

    await expect(engine.services.messages.remove({ messageId })).rejects.toBeInstanceOf(
      NotFoundError,
    );

    expect(await engine.repositories.messages.findById(messageId)).toMatchObject({ text: 'Ahoj' });
  });
});
