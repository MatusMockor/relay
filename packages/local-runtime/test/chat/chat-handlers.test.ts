import { CHAT_CHANNEL_ID, CHAT_INPUT, remoteMessage } from '@relay/engine/testing/chat';
import { chatInvokeChannels, type IpcStreamMessage } from '@relay/shared/ipc';
import { DEFAULT_DEVICE_SETTINGS } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { createChatHandlers, createChatStreamHandlers } from '../../src/handlers/chat-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { IpcStreamRouter } from '../../src/ipc/stream-router';
import {
  CHAT_ON,
  type ChatHarness,
  type ChatHarnessOptions,
  createChatHarness,
} from '../support/chat-runtime-harness';

const createRouters = (options?: ChatHarnessOptions) => {
  const harness = createChatHarness(options);
  return {
    harness,
    invoke: new IpcInvokeRouter(createChatHandlers(harness.runtime)),
    streams: new IpcStreamRouter(createChatStreamHandlers(harness.runtime)),
  };
};

const listen = async (streams: IpcStreamRouter, { time }: ChatHarness) => {
  const received: IpcStreamMessage[] = [];
  streams.start({ streamId: 's1', channel: 'local.chat.events', input: undefined }, (message) => {
    received.push(message);
  });
  await time.advance(0);
  return received;
};

describe('chat handlers', () => {
  it('covers every chat channel of the contract', () => {
    const { harness } = createRouters();

    expect(Object.keys(createChatHandlers(harness.runtime)).sort()).toEqual(
      Object.keys(chatInvokeChannels).sort(),
    );
  });

  it.each([
    ['the feature is off', { ...CHAT_ON, features: DEFAULT_DEVICE_SETTINGS.features }],
    ['the app is synced', { ...CHAT_ON, mode: 'synced' as const }],
  ])('refuses every call when %s', async (_name, settings) => {
    const { harness, streams } = createRouters({ settings });
    const calls = Object.values(createChatHandlers(harness.runtime)) as ((
      input: unknown,
    ) => Promise<unknown>)[];

    const results = await Promise.allSettled(calls.map((call) => call({})));
    const received = await listen(streams, harness);

    expect(results).toHaveLength(calls.length);
    results.forEach((result) => {
      expect(result).toMatchObject({ status: 'rejected', reason: { code: 'forbidden' } });
    });
    expect(received).toMatchObject([{ kind: 'error', error: { code: 'forbidden' } }]);
    expect(harness.provider.calls).toEqual([]);
  });

  it('serves the whole flow through validated channels', async () => {
    const { harness, invoke, streams } = createRouters();
    const dispatch = (channel: string, input?: unknown) => invoke.dispatch({ channel, input });
    harness.provider.messages = [remoteMessage(harness.time.now())];
    await harness.runtime.start();
    const received = await listen(streams, harness);

    const connected = await dispatch('local.chat.connections.connect', CHAT_INPUT);
    await harness.time.advance(0);
    const page = await dispatch('local.chat.messages.list', {
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 50,
    });
    const sent = await dispatch('local.chat.messages.send', {
      conversationId: CHAT_CHANNEL_ID,
      threadTs: null,
      text: 'Odpoveď',
      alsoInChannel: false,
    });
    const around = await dispatch('local.chat.messages.around', {
      conversationId: CHAT_CHANNEL_ID,
      ts: harness.provider.messages[0]?.ts,
      limit: 5,
    });
    const found = await dispatch('local.chat.messages.search', {
      query: 'odpoved',
      connectionId: null,
      conversationId: CHAT_CHANNEL_ID,
      source: 'stored',
      limit: 5,
    });
    const members = await dispatch('local.chat.members.list', {
      connectionId: 'slack_T1_U1',
    });
    await harness.time.advance(0);
    await harness.runtime.close();

    expect(connected).toMatchObject({ ok: true, data: { status: 'ok' } });
    expect(JSON.stringify(connected)).not.toContain('xoxp-');
    expect(page).toMatchObject({ ok: true, data: { messages: [{ authorName: 'Boris' }] } });
    expect(sent).toMatchObject({ ok: true, data: { status: 'sent', message: { isOwn: true } } });
    expect(around).toMatchObject({
      ok: true,
      data: { messages: [{ text: 'Ahoj' }, { text: 'Odpoveď' }], hasNewer: false },
    });
    expect(found).toMatchObject({ ok: true, data: { hits: [{ text: 'Odpoveď' }] } });
    expect(members).toMatchObject({ ok: true, data: [{ id: 'U1' }, { id: 'U2' }] });
    expect(received.filter(({ kind }) => kind !== 'event')).toEqual([]);
    expect(received).toContainEqual({
      streamId: 's1',
      kind: 'event',
      event: {
        type: 'messages.changed',
        conversationId: CHAT_CHANNEL_ID,
        threadTs: null,
        changes: [{ ts: expect.any(String) as string, kind: 'added' }],
      },
    });
  });

  it('rejects browser session tokens', async () => {
    const { harness, invoke } = createRouters();

    const result = await invoke.dispatch({
      channel: 'local.chat.connections.connect',
      input: { ...CHAT_INPUT, userToken: 'xoxc-1' },
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(harness.provider.calls).toEqual([]);
  });
});
