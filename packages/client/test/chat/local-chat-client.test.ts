import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { createLocalChatClient } from '@relay/client/local';
import { type ChatEvent, chatMessageId } from '@relay/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type ChatBridge, chatBridge } from '../support/chat-bridge';

const NOW = new Date('2026-12-15T10:00:00.000Z');
const UNKNOWN_MESSAGE = chatMessageId(demoChatIds.general, '1000000000.000000');

describe('local chat client', () => {
  let world: ChatBridge;
  let client: ChatClient;

  beforeEach(() => {
    world = chatBridge(createDemoChatClient({ now: () => NOW }));
    client = createLocalChatClient(world.bridge, { eventRetryDelaysMs: [5] });
  });

  afterEach(() => {
    client.dispose();
  });

  it('reads connections, conversations, members and emoji over the bridge', async () => {
    const connections = await client.listConnections();
    const conversations = await client.listConversations();

    expect(connections.map((item) => item.workspaceName)).toEqual([
      'Acme Digital',
      'Štúdio Severka',
    ]);
    expect(new Set(conversations.map((item) => item.kind))).toEqual(
      new Set(['channel', 'privateChannel', 'direct', 'group']),
    );
    expect(await client.listMembers(demoChatIds.acme)).toHaveLength(6);
    expect(await client.listEmoji(demoChatIds.acme)).toHaveLength(1);
  });

  it('writes messages, reactions and the read position over the bridge', async () => {
    const conversationId = demoChatIds.zuzana;
    const result = await client.sendMessage({
      conversationId,
      threadTs: null,
      text: 'Pošli, pozriem to hneď.',
      alsoInChannel: false,
    });
    expect(result.status).toBe('sent');
    const { messages } = await client.listMessages({ conversationId, before: null, limit: 50 });
    const last = messages.at(-1);
    expect(last?.text).toBe('Pošli, pozriem to hneď.');
    const messageId = last?.id ?? UNKNOWN_MESSAGE;

    await client.react({ messageId, name: '+1', active: true });
    await client.editMessage({ messageId, text: 'Pošli, pozriem to zajtra.' });
    await client.markRead({ conversationId, ts: last?.ts ?? '' });

    const after = await client.listMessages({ conversationId, before: null, limit: 1 });
    expect(after.messages[0]?.reactions).toEqual([
      { name: '+1', count: 1, mine: true, memberIds: ['U01SELF'] },
    ]);
    expect(after.messages[0]?.text).toBe('Pošli, pozriem to zajtra.');
    const conversation = (await client.listConversations()).find(
      (item) => item.id === conversationId,
    );
    expect(conversation?.unreadCount).toBe(0);

    await client.removeMessage(messageId);
    expect(
      (await client.listMessages({ conversationId, before: null, limit: 50 })).messages,
    ).toHaveLength(2);
  });

  it('covers settings, search, links, threads and files', async () => {
    const { hits } = await client.searchMessages({
      query: 'kosik',
      connectionId: null,
      limit: 10,
    });
    const root = hits.find((hit) => hit.text.startsWith('Zákazník'));
    expect(root?.threadTs).toBe(root?.ts);
    expect(
      await client.getThread({ conversationId: demoChatIds.general, threadTs: root?.ts ?? '' }),
    ).toHaveLength(4);
    const around = await client.listMessagesAround({
      conversationId: demoChatIds.general,
      ts: root?.ts ?? '',
      limit: 1,
    });
    expect(around.messages[0]?.id).toBe(root?.messageId);
    expect(around.messages.length).toBeLessThanOrEqual(2);
    const cake = await client.searchMessages({ query: 'tortička', connectionId: null, limit: 1 });
    const messageId = cake.hits[0]?.messageId ?? UNKNOWN_MESSAGE;
    expect((await client.getPermalink(messageId)).url).toMatch(
      /^https:\/\/acme-digital\.slack\.com\/archives\/C03RANDOM\/p\d{16}$/,
    );
    expect((await client.readFile({ messageId, fileId: 'F01TORTA' })).mimeType).toBe('image/png');
    expect(
      (await client.updateConnection({ id: demoChatIds.acme, agentAccess: true })).agentAccess,
    ).toBe(true);
    expect(
      (await client.setConversationVisible({ id: demoChatIds.hiring, visible: true })).visible,
    ).toBe(true);
    await client.disconnect(demoChatIds.severka);
    expect(await client.listConnections()).toHaveLength(1);
  });

  it('opens the event stream only while somebody listens', () => {
    expect(world.streams.size).toBe(0);
    const first = client.subscribe(() => undefined);
    const second = client.subscribe(() => undefined);
    expect(world.streams.size).toBe(1);
    first();
    expect(world.streams.size).toBe(1);
    second();
    expect(world.streams.size).toBe(0);
  });

  it('announces a reset after the stream was reopened', async () => {
    const events: ChatEvent[] = [];
    client.subscribe((event) => events.push(event));
    const [stream] = world.streams;
    world.streams.clear();

    stream?.onEnd?.();

    await expect.poll(() => events).toEqual([{ type: 'reset' }]);
    expect(world.streams.size).toBe(1);
  });
});
