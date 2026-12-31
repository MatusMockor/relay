import { beforeEach, describe, expect, it } from 'vitest';
import { ChatUnreachableError } from '../../src';
import {
  CHAT_LISTENING_MARGIN_MS,
  CHAT_SILENT_AFTER_MESSAGES,
} from '../../src/services/chat/shared/chat-silence-watch';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_INPUT,
  type ChatTestEngine,
  createChatTestEngine,
  remoteMessage,
} from '../support/chat';

const CHANGED = { type: 'connection.changed', connectionId: CHAT_CONNECTION_ID };

describe('live messages that never come', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
  });

  const silent = async () => (await engine.services.connections.list())[0]?.liveSilent === true;

  const listen = () =>
    engine.sync.openLive(CHAT_CONNECTION_ID, {
      onEvent: () => undefined,
      onClosed: () => undefined,
    });

  const send = async (count: number, overrides: Parameters<typeof remoteMessage>[1] = {}) => {
    for (let sent = 0; sent < count; sent += 1) {
      await engine.timers.advance(CHAT_LISTENING_MARGIN_MS + 1_000);
      engine.provider.messages.push(remoteMessage(engine.clock.now(), overrides));
    }
    await engine.timers.advance(CHAT_LISTENING_MARGIN_MS + 1_000);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
  };

  it('are noticed once enough messages arrived without a single event', async () => {
    await listen();

    await send(CHAT_SILENT_AFTER_MESSAGES - 1);
    expect(await silent()).toBe(false);
    engine.events.clear();
    await send(1);

    expect(await silent()).toBe(true);
    expect(engine.events.published).toContainEqual(CHANGED);
  });

  it('are not suspected when any event came', async () => {
    await listen();
    engine.provider.emit({ type: 'membersChanged', memberId: null });

    await send(CHAT_SILENT_AFTER_MESSAGES);

    expect(await silent()).toBe(false);
  });

  it('are still suspected when only the session itself asks for a new read', async () => {
    await listen();
    engine.provider.emit({ type: 'resync' });

    await send(CHAT_SILENT_AFTER_MESSAGES);

    expect(await silent()).toBe(true);
  });

  it('are no longer reported after the first event', async () => {
    await listen();
    await send(CHAT_SILENT_AFTER_MESSAGES);
    engine.events.clear();

    engine.provider.emit({ type: 'emojiChanged' });

    expect(await silent()).toBe(false);
    expect(engine.events.published).toContainEqual(CHANGED);
  });

  it('are not blamed for messages from the time without a session', async () => {
    const session = await listen();
    await session.close();
    await send(CHAT_SILENT_AFTER_MESSAGES);
    await listen();
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await silent()).toBe(false);
  });

  it('are not blamed for messages from an interruption', async () => {
    await listen();
    const listener = engine.provider.sessions[0]?.listener;
    listener?.onInterrupted?.(new ChatUnreachableError('Slack je nedostupný'));
    await send(CHAT_SILENT_AFTER_MESSAGES);
    listener?.onRestored?.();
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(await silent()).toBe(false);
  });

  it('do not count notices of the system', async () => {
    await listen();

    await send(CHAT_SILENT_AFTER_MESSAGES, { isSystem: true });

    expect(await silent()).toBe(false);
  });

  it('get a new chance with new tokens', async () => {
    await listen();
    await send(CHAT_SILENT_AFTER_MESSAGES);

    await engine.services.connections.connect({ ...CHAT_INPUT, appToken: 'xapp-test-2' });

    expect(await silent()).toBe(false);
  });
});
