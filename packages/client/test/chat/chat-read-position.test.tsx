// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { useChatConversations, useChatSync, useMarkChatRead } from '@relay/client/react';
import type { ChatConversation } from '@relay/shared';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderChatHook } from '../support/chat-hook';

const useWorld = () => {
  useChatSync();
  return { conversations: useChatConversations(), markRead: useMarkChatRead() };
};

const open = async (client: ChatClient) => {
  const { result } = renderChatHook(client, useWorld);
  const general = (): ChatConversation | undefined =>
    result.current.conversations.data?.find((item) => item.id === demoChatIds.general);
  await waitFor(() => {
    expect(general()?.unreadCount).toBe(2);
  });
  const mark = (ts: string) => {
    act(() => {
      result.current.markRead.mutate({ conversationId: demoChatIds.general, ts });
    });
  };
  return { result, general, mark };
};

const failingRead = () => {
  let fail: (error: Error) => void = () => undefined;
  const answer = new Promise<void>((_resolve, reject) => {
    fail = reject;
  });
  return {
    answer,
    fail: () => {
      fail(new Error('spadlo'));
    },
  };
};

describe('read position of a conversation', () => {
  afterEach(cleanup);

  it('returns to the previous state when marking fails, even without a refresh', async () => {
    const demo = createDemoChatClient();
    const read = failingRead();
    let offline = false;
    const { result, general, mark } = await open({
      ...demo,
      markRead: () => read.answer,
      listConversations: () =>
        offline ? Promise.reject(new Error('offline')) : demo.listConversations(),
    });
    const before = general();
    offline = true;

    mark(before?.latest?.ts ?? '');
    await waitFor(() => {
      expect(general()).toMatchObject({ unreadCount: 0, mentionCount: 0 });
    });
    read.fail();

    await waitFor(() => {
      expect(result.current.markRead.isError).toBe(true);
    });
    expect(general()).toEqual(before);
  });

  it('keeps messages that arrived while a failing request was running', async () => {
    const demo = createDemoChatClient();
    const read = failingRead();
    let arrived = false;
    let offline = false;
    const withNew = (item: ChatConversation): ChatConversation =>
      arrived && item.id === demoChatIds.general ? { ...item, unreadCount: 3 } : item;
    const { result, general, mark } = await open({
      ...demo,
      markRead: () => read.answer,
      listConversations: async () => {
        if (offline) {
          return Promise.reject(new Error('offline'));
        }
        return (await demo.listConversations()).map(withNew);
      },
    });
    mark(general()?.latest?.ts ?? '');
    await waitFor(() => {
      expect(general()?.unreadCount).toBe(0);
    });

    arrived = true;
    await act(() => result.current.conversations.refetch());
    await waitFor(() => {
      expect(general()?.unreadCount).toBe(3);
    });
    offline = true;
    read.fail();

    await waitFor(() => {
      expect(result.current.markRead.isError).toBe(true);
    });
    expect(general()?.unreadCount).toBe(3);
  });

  it('never moves backwards', async () => {
    const { result, general, mark } = await open(createDemoChatClient());
    const latest = general()?.latest?.ts ?? '';
    mark(latest);
    await waitFor(() => {
      expect(result.current.markRead.isSuccess).toBe(true);
      expect(general()?.lastReadTs).toBe(latest);
    });

    const seen: (string | null | undefined)[] = [];
    mark('1000000000.000001');
    seen.push(general()?.lastReadTs);
    await waitFor(() => {
      expect(result.current.markRead.isSuccess).toBe(true);
    });
    await act(() => result.current.conversations.refetch());
    seen.push(general()?.lastReadTs);

    expect(seen).toEqual([latest, latest]);
    expect(general()?.unreadCount).toBe(0);
  });
});
