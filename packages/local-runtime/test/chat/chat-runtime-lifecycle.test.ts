import { ProviderError } from '@relay/engine';
import { CHAT_CHANNEL_ID, CHAT_CONNECTION_ID, CHAT_INPUT } from '@relay/engine/testing/chat';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type ChatHarness,
  createChatHarness,
  createConnectedChatHarness,
  hold,
  say,
  storedTexts,
  switchChat,
} from '../support/chat-runtime-harness';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

const running: ChatHarness[] = [];

const startConnected = async (): Promise<ChatHarness> => {
  const harness = await createConnectedChatHarness();
  running.push(harness);
  return harness;
};

describe('chat runtime lifecycle', () => {
  afterEach(async () => {
    await Promise.all(running.splice(0).map(({ runtime }) => runtime.close()));
  });

  it('replaces the running session when the tokens change', async () => {
    const harness = await startConnected();

    await harness.runtime.services.connections.connect({ ...CHAT_INPUT, appToken: 'xapp-test-2' });
    await harness.time.advance(0);

    expect(harness.provider.openSessions()).toBe(1);
    expect(harness.provider.sessions).toHaveLength(2);
  });

  it('stops the session before it deletes the data', async () => {
    const harness = await startConnected();

    await harness.runtime.services.connections.disconnect({ id: CHAT_CONNECTION_ID });
    await harness.time.advance(10 * MINUTE);

    expect(harness.provider.openSessions()).toBe(0);
    expect(await harness.repositories.conversations.list()).toEqual([]);
    expect(harness.secrets.stored.size).toBe(0);
  });

  it('does not wait for a stuck provider call when it stops', async () => {
    const harness = await startConnected();
    harness.provider.gates.set('history', () => new Promise(() => undefined));
    harness.provider.gates.set('markRead', () => new Promise(() => undefined));
    harness.provider.emit({ type: 'resync' });
    await harness.runtime.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: harness.provider.tsNow(),
    });
    await harness.time.advance(0);

    const closing = harness.runtime.close();
    await harness.time.advance(3 * SECOND);
    await closing;

    expect(harness.provider.openSessions()).toBe(0);
    expect(harness.time.pendingCount).toBe(0);
  });

  it('stores nothing that arrives after it stopped', async () => {
    const harness = await startConnected();
    let answer: () => void = () => undefined;
    harness.provider.gates.set(
      'history',
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    say(harness, 'neskorá');
    harness.provider.emit({ type: 'resync' });
    await harness.time.advance(0);

    await harness.settings.update({ hiddenSources: ['slack'] });
    await harness.time.advance(0);
    answer();
    await harness.time.advance(0);

    expect(await storedTexts(harness)).toEqual([]);
    expect(harness.time.pendingCount).toBe(0);
  });

  it('contacts nobody while no workspace is connected', async () => {
    const harness = createChatHarness();
    await harness.runtime.start();
    await harness.time.advance(MINUTE);

    expect(harness.provider.sessions).toEqual([]);
    expect(harness.provider.calls).toEqual([]);
    await harness.runtime.close();
  });

  it('stays closed when it is closed during the start', async () => {
    const harness = createChatHarness();
    await harness.runtime.services.connections.connect(CHAT_INPUT);

    const starting = harness.runtime.start();
    await harness.runtime.close();
    await starting;
    await harness.time.advance(MINUTE);

    expect(harness.provider.openSessions()).toBe(0);
    expect(harness.time.pendingCount).toBe(0);
  });

  it('does not reopen a workspace while it is being disconnected', async () => {
    const harness = await startConnected();
    harness.secrets.beforeDelete = async () => {
      await harness.runtime.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: false });
      await harness.time.advance(0);
    };

    await harness.runtime.services.connections.disconnect({ id: CHAT_CONNECTION_ID });

    expect(harness.provider.sessions).toHaveLength(1);
    expect(harness.provider.openSessions()).toBe(0);
  });

  it('follows the settings without a restart', async () => {
    const harness = await startConnected();
    await harness.settings.update({ hiddenSources: ['slack'] });
    await harness.time.advance(0);
    const off = harness.provider.openSessions();
    const pending = harness.time.pendingCount;
    await harness.settings.update({ hiddenSources: [] });
    await harness.time.advance(0);
    const on = harness.provider.openSessions();
    await harness.settings.update({ mode: 'synced' });
    await harness.time.advance(0);

    expect([off, pending, on, harness.provider.openSessions()]).toEqual([0, 0, 1, 0]);
  });

  it('stays off when it was switched on for a moment while a request was held', async () => {
    const harness = await startConnected();
    const emoji = hold(harness, 'customEmoji');
    harness.provider.emit({ type: 'emojiChanged' });
    await harness.time.advance(0);

    await switchChat(harness, false, true, false);
    await harness.time.advance(0);
    const calls = harness.provider.calls.length;
    emoji.release();
    await harness.time.advance(MINUTE);

    expect(harness.provider.halted).toBe(true);
    expect(harness.provider.sessions).toHaveLength(1);
    expect(harness.provider.openSessions()).toBe(0);
    expect(harness.provider.calls).toHaveLength(calls);
    expect(harness.time.pendingCount).toBe(0);
  });

  it('runs one session when it ends switched on while a request was held', async () => {
    const harness = await startConnected();
    const emoji = hold(harness, 'customEmoji');
    harness.provider.emit({ type: 'emojiChanged' });
    await harness.time.advance(0);

    await switchChat(harness, false, true, false, true);
    await harness.time.advance(0);
    emoji.release();
    await harness.time.advance(MINUTE);

    expect(harness.provider.halted).toBe(false);
    expect(harness.provider.sessions).toHaveLength(2);
    expect(harness.provider.openSessions()).toBe(1);
  });

  it('stays off when it is switched off while it wakes up', async () => {
    const harness = await startConnected();
    const emoji = hold(harness, 'customEmoji');
    harness.provider.emit({ type: 'emojiChanged' });
    await harness.time.advance(0);

    harness.power.emitSuspend();
    harness.power.emitResume();
    await switchChat(harness, false);
    emoji.release();
    await harness.time.advance(MINUTE);

    expect(harness.provider.halted).toBe(true);
    expect(harness.provider.openSessions()).toBe(0);
    expect(harness.time.pendingCount).toBe(0);
  });

  it('does nothing while the feature is off', async () => {
    const harness = await startConnected();
    await harness.settings.update({ hiddenSources: ['slack'] });
    await harness.time.advance(0);
    const calls = harness.provider.calls.length;
    await harness.time.advance(120 * MINUTE);

    expect(harness.provider.calls).toHaveLength(calls);
  });

  it('sends no pending read mark after the feature is turned off', async () => {
    const harness = await startConnected();
    await harness.runtime.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: harness.provider.tsNow(),
    });

    await harness.settings.update({ hiddenSources: ['slack'] });
    await harness.time.advance(MINUTE);
    expect(harness.provider.count('markRead')).toBe(0);
    expect(harness.provider.halted).toBe(true);

    await harness.settings.update({ hiddenSources: [] });
    await harness.time.advance(0);
    expect(harness.provider.halted).toBe(false);
    expect(harness.provider.openSessions()).toBe(1);
  });

  it('polls as without live messages while the live session is interrupted', async () => {
    const harness = await startConnected();
    const minute = async () => {
      for (let step = 0; step < 6; step += 1) {
        await harness.time.advance(10 * SECOND);
      }
    };
    await harness.runtime.services.messages.list({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 10,
    });
    await minute();
    const listener = harness.provider.sessions[0]?.listener;
    const quiet = harness.provider.count('history');
    await minute();
    expect(harness.provider.count('history')).toBe(quiet);

    listener?.onInterrupted?.(new ProviderError('Spojenie zablokované'));
    await minute();
    expect(harness.provider.count('history')).toBeGreaterThan(quiet);
  });

  it('reports pending read marks before it closes', async () => {
    const harness = await startConnected();
    const ts = harness.provider.tsNow();
    await harness.time.advance(SECOND);
    await harness.runtime.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: harness.provider.tsNow(),
    });

    await harness.runtime.close();

    expect(ts).not.toBe(harness.provider.tsNow());
    expect(harness.provider.count('markRead')).toBe(1);
    expect(harness.time.pendingCount).toBe(0);
  });
});
