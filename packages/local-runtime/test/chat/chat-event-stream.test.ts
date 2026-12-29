import { CHAT_CHANNEL_ID, CHAT_CONNECTION_ID, CHAT_DIRECT_ID } from '@relay/engine/testing/chat';
import type { ChatEvent } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { EventHub, streamChatEvents } from '../../src';

const changed = (conversationId: typeof CHAT_CHANNEL_ID): ChatEvent => ({
  type: 'conversation.changed',
  conversationId,
});

const collect = async (published: readonly ChatEvent[], maxBuffered?: number) => {
  const hub = new EventHub<ChatEvent>();
  const controller = new AbortController();
  const stream = streamChatEvents(hub, controller.signal, maxBuffered);
  const first = stream.next();
  await Promise.resolve();
  published.forEach((event) => {
    hub.publish(event);
  });
  const received = [(await first).value as ChatEvent];
  hub.publish({ type: 'emoji.changed', connectionId: CHAT_CONNECTION_ID });
  for await (const event of stream) {
    if (event.type === 'emoji.changed') {
      break;
    }
    received.push(event);
  }
  return { received, listeners: hub.listenerCount };
};

describe('chat event stream', () => {
  it('merges repeated events and unsubscribes at the end', async () => {
    const { received, listeners } = await collect([
      changed(CHAT_CHANNEL_ID),
      changed(CHAT_CHANNEL_ID),
      changed(CHAT_DIRECT_ID),
    ]);

    expect(received).toEqual([changed(CHAT_CHANNEL_ID), changed(CHAT_DIRECT_ID)]);
    expect(listeners).toBe(0);
  });

  it('asks for a full reload instead of dropping events silently', async () => {
    const { received } = await collect(
      [
        changed(CHAT_CHANNEL_ID),
        changed(CHAT_DIRECT_ID),
        { type: 'connection.changed', connectionId: CHAT_CONNECTION_ID },
      ],
      2,
    );

    expect(received).toEqual([{ type: 'reset' }]);
  });

  it('ends when the listener leaves', async () => {
    const controller = new AbortController();
    const stream = streamChatEvents(new EventHub<ChatEvent>(), controller.signal);
    const next = stream.next();
    await Promise.resolve();
    controller.abort();

    expect((await next).done).toBe(true);
  });
});
