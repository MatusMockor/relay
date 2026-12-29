import { beforeEach, describe, expect, it } from 'vitest';
import {
  ChatRateLimitedError,
  ChatUnreachableError,
  ProviderError,
  ReauthorizationRequiredError,
} from '../../src';
import {
  CHAT_LIVE_LOST_AFTER_MS,
  CHAT_LOST_AFTER_MS,
  CHAT_RETRY_MS,
} from '../../src/services/chat/shared/chat-reachability';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
} from '../support/chat';

const CHANGED = { type: 'connection.changed', connectionId: CHAT_CONNECTION_ID };

describe('chat reachability', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  const status = async () => (await engine.services.connections.list())[0]?.status;

  const liveInterrupted = async () =>
    (await engine.services.connections.list())[0]?.liveInterrupted === true;

  const sync = () => engine.sync.syncConversation(CHAT_CHANNEL_ID).catch(() => null);

  const goDown = async (error: Error = new ChatUnreachableError('Slack je nedostupný')) => {
    engine.provider.failures.set('history', error);
    engine.provider.failures.set('member', error);
    await sync();
  };

  const comeBack = () => {
    engine.provider.failures.clear();
  };

  it('shows an outage after a short while without anybody sending a message', async () => {
    await goDown();
    expect(await status()).toBe('ok');

    await engine.timers.advance(CHAT_LOST_AFTER_MS);

    expect(await status()).toBe('connecting');
    expect(engine.events.published).toContainEqual(CHANGED);
  });

  it('says nothing about a short reconnect', async () => {
    await goDown();
    await engine.timers.advance(CHAT_LOST_AFTER_MS - 1);
    comeBack();
    await sync();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);

    expect(await status()).toBe('ok');
    expect(engine.events.published).not.toContainEqual(CHANGED);
    expect(engine.timers.size).toBe(0);
  });

  it('keeps trying on its own until the provider answers', async () => {
    await goDown();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    await engine.timers.advance(CHAT_RETRY_MS);
    expect(await status()).toBe('connecting');
    comeBack();
    engine.events.clear();

    await engine.timers.advance(CHAT_RETRY_MS);

    expect(await status()).toBe('ok');
    expect(engine.events.published).toEqual([CHANGED]);
    expect(engine.timers.size).toBe(0);
  });

  it('follows the live session', async () => {
    await engine.sync.openLive(CHAT_CONNECTION_ID, {
      onEvent: () => undefined,
      onClosed: () => undefined,
    });
    const listener = engine.provider.sessions[0]?.listener;

    listener?.onInterrupted?.(new ProviderError('Spojenie zablokované'));
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    expect(await status()).toBe('ok');

    listener?.onInterrupted?.(new ChatUnreachableError('Slack je nedostupný'));
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    expect(await status()).toBe('connecting');

    listener?.onRestored?.();
    expect(await status()).toBe('ok');
  });

  it('tells a lasting loss of live messages from an unreachable provider', async () => {
    await engine.sync.openLive(CHAT_CONNECTION_ID, {
      onEvent: () => undefined,
      onClosed: () => undefined,
    });
    const listener = engine.provider.sessions[0]?.listener;

    listener?.onInterrupted?.(new ProviderError('Spojenie zablokované'));
    await engine.timers.advance(CHAT_LIVE_LOST_AFTER_MS - 1);
    expect(await liveInterrupted()).toBe(false);
    await sync();
    await engine.timers.advance(1);

    expect(await status()).toBe('ok');
    expect(await liveInterrupted()).toBe(true);
    expect(engine.events.published).toContainEqual(CHANGED);

    listener?.onRestored?.();
    expect(await liveInterrupted()).toBe(false);
  });

  it('says nothing about a routine reconnect of the live session', async () => {
    await engine.sync.openLive(CHAT_CONNECTION_ID, {
      onEvent: () => undefined,
      onClosed: () => undefined,
    });
    const listener = engine.provider.sessions[0]?.listener;
    listener?.onInterrupted?.(new ProviderError('Spojenie zablokované'));
    await engine.timers.advance(CHAT_LIVE_LOST_AFTER_MS / 2);
    listener?.onRestored?.();
    await engine.timers.advance(CHAT_LIVE_LOST_AFTER_MS);

    expect(await liveInterrupted()).toBe(false);
    expect(engine.events.published).not.toContainEqual(CHANGED);
    expect(engine.timers.size).toBe(0);
  });

  it('notices live messages that never started to arrive', async () => {
    engine.provider.failures.set('openLive', new ProviderError('Spojenie zablokované'));
    const listener = { onEvent: () => undefined, onClosed: () => undefined };
    await engine.sync.openLive(CHAT_CONNECTION_ID, listener).catch(() => null);
    await engine.timers.advance(CHAT_LIVE_LOST_AFTER_MS);
    expect(await liveInterrupted()).toBe(true);

    engine.provider.failures.clear();
    await engine.sync.openLive(CHAT_CONNECTION_ID, listener);
    expect(await liveInterrupted()).toBe(false);
  });

  it('takes a refusal for an answer', async () => {
    await goDown();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    await goDown(new ChatRateLimitedError('Slack spomaľuje', 1_000));
    expect(await status()).toBe('ok');

    await goDown();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    await goDown(new ReauthorizationRequiredError('Token neplatí'));
    expect(await status()).toBe('error');
    expect(engine.timers.size).toBe(0);
  });

  it('forgets the outage with the connection and at the end of the session', async () => {
    await goDown();
    await engine.sync.release();
    expect(engine.timers.size).toBe(0);

    await goDown();
    await engine.timers.advance(CHAT_LOST_AFTER_MS);
    await engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID });
    expect(engine.timers.size).toBe(0);
  });
});
