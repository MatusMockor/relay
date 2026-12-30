import type { ChatTs } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { RemoteChatMessage } from '../../src';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteMessage,
} from '../support/chat';

const OLD = 60 * 24 * 90;

describe('changes of chat messages that are not stored', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    engine.events.clear();
  });

  const rewrite = (message: RemoteChatMessage) =>
    engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'message',
      change: 'updated',
      message: { ...message, text: 'Oprava' },
    });

  const drop = ({ ts, threadTs }: RemoteChatMessage) =>
    engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'messageRemoved',
      externalId: 'C1',
      ts,
      threadTs,
    });

  const changes = () => engine.events.published.filter(({ type }) => type === 'messages.changed');

  const announced = (ts: ChatTs, kind: string, threadTs: ChatTs | null = null) => ({
    type: 'messages.changed',
    conversationId: CHAT_CHANNEL_ID,
    threadTs,
    changes: [{ ts, kind }],
  });

  it.each([
    { title: 'older than the stored history', age: OLD, stored: 0 },
    { title: 'missing from the stored history', age: 5, stored: 1 },
  ])('announces an edit of a message $title', async ({ age, stored }) => {
    const message = remoteMessage(minutesBefore(age));

    await rewrite(message);

    expect(changes()).toEqual([announced(message.ts, 'edited')]);
    expect(engine.repositories.tables.messages.size).toBe(stored);
  });

  it.each([
    { title: 'older than the stored history', age: OLD },
    { title: 'missing from the stored history', age: 5 },
  ])('announces the removal of a message $title once', async ({ age }) => {
    const message = remoteMessage(minutesBefore(age));

    await drop(message);
    await drop(message);

    expect(changes()).toEqual([announced(message.ts, 'removed')]);
  });

  it('announces a removed old reply in its thread and in the channel', async () => {
    const root = remoteMessage(minutesBefore(OLD));
    const reply = remoteMessage(minutesBefore(OLD - 1), { threadTs: root.ts });

    await drop(reply);

    expect(changes()).toEqual([
      announced(reply.ts, 'removed'),
      announced(reply.ts, 'removed', root.ts),
    ]);
  });

  it('announces what the owner did with an own old message', async () => {
    const own = remoteMessage(minutesBefore(OLD), { authorId: 'U1' });
    engine.provider.messages = [own];
    const messageId = messageIdOf(CHAT_CHANNEL_ID, own.ts);

    await engine.services.messages.edit({ messageId, text: 'Oprava' });
    await engine.services.messages.remove({ messageId });

    expect(changes()).toEqual([announced(own.ts, 'edited'), announced(own.ts, 'removed')]);
    expect(engine.repositories.tables.messages.size).toBe(0);
  });

  it('rewrites a message that waits to be pruned', async () => {
    const message = remoteMessage(minutesBefore(5));
    engine.provider.messages = [message];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.clock.advance(OLD * 60_000);
    engine.events.clear();

    await rewrite(message);

    const id = messageIdOf(CHAT_CHANNEL_ID, message.ts);
    expect(await engine.repositories.messages.findById(id)).toMatchObject({ text: 'Oprava' });
    expect(changes()).toEqual([announced(message.ts, 'edited')]);
  });

  it('says nothing about old messages that a page brings', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(OLD))];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(changes()).toEqual([]);
  });
});
