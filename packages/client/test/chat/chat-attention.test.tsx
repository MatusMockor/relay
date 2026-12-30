// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { createLocalChatClient } from '@relay/client/local';
import { useChatAttention, useChatSync } from '@relay/client/react';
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
});
