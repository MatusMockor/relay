// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, DEMO_SELF, demoChatIds } from '@relay/client/demo';
import { createLocalChatClient } from '@relay/client/local';
import { useChatAttention, useChatSync, useMarkChatThreadRead } from '@relay/client/react';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { chatBridge } from '../support/chat-bridge';
import { renderChatHook } from '../support/chat-hook';

const NOW = new Date('2026-12-15T10:00:00.000Z');

const useWorld = () => {
  useChatSync();
  return useChatAttention();
};

const demo = () => createDemoChatClient({ now: () => NOW });

const waiting = async (client: ChatClient) =>
  (await client.listAttention()).map(({ message, isMention }) => [
    message.conversationId,
    isMention,
  ]);

describe('chat attention', () => {
  afterEach(cleanup);

  it('reads the last mention and the last direct message over the bridge', async () => {
    const client = createLocalChatClient(chatBridge(demo()).bridge);

    const found = await client.listAttention();
    client.dispose();

    expect(found.map(({ message, isMention }) => [message.conversationId, isMention])).toEqual([
      [demoChatIds.general, true],
      [demoChatIds.zuzana, false],
    ]);
    expect(found[0]?.message.text).toContain('vieš sa pozrieť na padajúce platby kartou?');
  });

  it('asks again after a thread was read', async () => {
    const calls: unknown[] = [];
    const inner = createLocalChatClient(chatBridge(demo()).bridge);
    const client: ChatClient = {
      ...inner,
      listAttention: () => {
        calls.push('attention');
        return inner.listAttention();
      },
      markThreadRead: (input) => {
        calls.push(input);
        return inner.markThreadRead(input);
      },
    };
    const useReading = () => ({ attention: useChatAttention(), reading: useMarkChatThreadRead() });
    const { result } = renderChatHook(client, useReading);
    await waitFor(() => {
      expect(result.current.attention.data).toHaveLength(2);
    });
    const ts = result.current.attention.data?.[0]?.message.ts ?? '';
    const input = { conversationId: demoChatIds.general, threadTs: ts, ts };

    act(() => {
      result.current.reading.mutate(input);
    });

    await waitFor(() => {
      expect(result.current.reading.isSuccess).toBe(true);
      expect(calls).toEqual(['attention', input, 'attention']);
    });
    client.dispose();
  });

  it('drops a message after an answer in its thread', async () => {
    const client = demo();
    const [mention] = await client.listAttention();

    await client.sendMessage({
      conversationId: demoChatIds.general,
      threadTs: mention?.message.ts ?? null,
      text: 'Pozriem sa na to.',
      alsoInChannel: false,
    });

    expect(await waiting(client)).toEqual([[demoChatIds.zuzana, false]]);
  });

  it('follows the read state without asking for each conversation', async () => {
    const calls: string[] = [];
    const inner = demo();
    const client: ChatClient = {
      ...inner,
      listAttention: () => {
        calls.push('attention');
        return inner.listAttention();
      },
      listMessages: (input) => {
        calls.push('messages');
        return inner.listMessages(input);
      },
    };
    const { result } = renderChatHook(client, useWorld);
    await waitFor(() => {
      expect(result.current.data).toHaveLength(2);
    });
    const ts = result.current.data?.[1]?.message.ts ?? '';

    await act(() => client.markRead({ conversationId: demoChatIds.zuzana, ts }));

    await waitFor(() => {
      expect(result.current.data).toHaveLength(1);
    });
    expect(calls).toEqual(['attention', 'attention']);
  });

  it('waits for the owner in their own thread until it is read or answered', async () => {
    const client = createDemoChatClient({
      now: () => NOW,
      workspaces: [
        {
          teamId: 'T01ACME',
          name: 'Acme Digital',
          url: 'https://acme-digital.slack.com',
          selfId: DEMO_SELF,
          showAll: true,
          members: [],
          emoji: [],
          conversations: [
            {
              externalId: 'C01GENERAL',
              kind: 'channel',
              name: 'vseobecne',
              messages: [
                {
                  minutesAgo: 30,
                  author: DEMO_SELF,
                  text: 'Moje vlákno',
                  replies: [{ minutesAgo: 20, author: 'U01LUCIA', text: 'Odpoveď' }],
                },
                {
                  minutesAgo: 25,
                  author: 'U01LUCIA',
                  text: 'Cudzie vlákno',
                  replies: [{ minutesAgo: 10, author: 'U01PETER', text: 'Nie pre mňa' }],
                },
              ],
            },
          ],
        },
      ],
    });
    const [item, ...others] = await client.listAttention();
    expect(item).toMatchObject({ isMention: false, message: { text: 'Odpoveď' } });
    expect(others).toEqual([]);

    await client.markThreadRead({
      conversationId: demoChatIds.general,
      threadTs: item?.message.threadTs ?? '',
      ts: item?.message.ts ?? '',
    });

    expect(await client.listAttention()).toEqual([]);
  });

  it.each([
    [false, ['Pre skupinu']],
    [true, []],
  ])('waits for a reply in a group thread of others (muted: %s)', async (muted, expected) => {
    const inner = createDemoChatClient({
      now: () => NOW,
      workspaces: [
        {
          teamId: 'T01ACME',
          name: 'Acme Digital',
          url: 'https://acme-digital.slack.com',
          selfId: DEMO_SELF,
          showAll: true,
          members: [],
          emoji: [],
          conversations: [
            {
              externalId: 'G01TRIO',
              kind: 'group',
              name: 'Lucia, Peter',
              muted,
              messages: [
                {
                  minutesAgo: 25,
                  author: 'U01LUCIA',
                  text: 'Cudzie vlákno',
                  replies: [{ minutesAgo: 10, author: 'U01PETER', text: 'Pre skupinu' }],
                },
              ],
            },
          ],
        },
      ],
    });

    const texts = (await inner.listAttention())
      .filter(({ message }) => message.threadTs !== null)
      .map(({ message }) => message.text);

    expect(texts).toEqual(expected);
  });
});
