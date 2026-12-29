import { beforeEach, describe, expect, it } from 'vitest';
import { ChatUnreachableError } from '../../src';
import { CHAT_READ_DELAY_MS } from '../../src/services/chat/messages/chat-read-marker';
import {
  CHAT_LOST_AFTER_MS,
  CHAT_RETRY_MS,
} from '../../src/services/chat/shared/chat-reachability';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  tsOf,
} from '../support/chat';

const UNREACHABLE = new ChatUnreachableError('Slack je nedostupný');

describe('chat that is switched off', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  const held = (method: 'history' | 'markRead' | 'member') => {
    const waiting: { release: () => void } = { release: () => undefined };
    engine.provider.gates.set(
      method,
      () =>
        new Promise((resolve) => {
          waiting.release = resolve;
        }),
    );
    engine.provider.failures.set(method, UNREACHABLE);
    return waiting;
  };

  const sync = () => engine.sync.syncConversation(CHAT_CHANNEL_ID).catch(() => null);

  const markRead = () =>
    engine.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: tsOf(minutesBefore(1)),
    });

  const settle = () => engine.timers.advance(0);

  it('asks for nothing until it is switched on again', async () => {
    await markRead();
    const calls = engine.provider.calls.length;

    engine.sync.silence();
    await engine.sync.release();
    await sync();
    await markRead();
    await engine.timers.advance(CHAT_READ_DELAY_MS);

    expect(engine.provider.calls).toHaveLength(calls);
    expect(engine.provider.halted).toBe(true);

    engine.sync.resume();
    await sync();
    expect(engine.provider.calls).toHaveLength(calls);
    expect(engine.provider.halted).toBe(true);

    engine.sync.speak();
    await sync();
    expect(engine.provider.calls.length).toBeGreaterThan(calls);
    expect(engine.provider.halted).toBe(false);
  });

  it('ignores a failure that arrives after the session ended', async () => {
    const history = held('history');
    const syncing = sync();
    await settle();

    await engine.sync.release();
    history.release();
    await syncing;

    expect(engine.timers.size).toBe(0);
  });

  it('does not start asking again when the last read marks fail', async () => {
    const reads = held('markRead');
    await markRead();

    const releasing = engine.sync.release();
    await settle();
    reads.release();
    await releasing;

    expect(engine.provider.count('markRead')).toBe(1);
    expect(engine.timers.size).toBe(0);
  });

  it('ends a check of an unreachable provider that is under way', async () => {
    engine.provider.failures.set('history', UNREACHABLE);
    await sync();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    const member = held('member');
    await engine.timers.advance(CHAT_RETRY_MS);
    expect(engine.provider.count('member')).toBe(1);

    engine.sync.silence();
    member.release();
    await settle();
    await engine.timers.advance(CHAT_RETRY_MS * 3);

    expect(engine.provider.count('member')).toBe(1);
    expect(engine.timers.size).toBe(0);
  });

  it('does not let a failure of the previous session into the next one', async () => {
    const history = held('history');
    const syncing = sync();
    await settle();
    await engine.sync.release();
    engine.sync.resume();

    history.release();
    await syncing;
    await engine.timers.advance(CHAT_LOST_AFTER_MS);

    const [connection] = await engine.services.connections.list();
    expect(connection).toMatchObject({ id: CHAT_CONNECTION_ID, status: 'ok' });
  });
});
