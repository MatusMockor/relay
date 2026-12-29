// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import {
  ChatClientProvider,
  chatKeys,
  useChatConversations,
  useChatMessages,
  useChatSync,
  useConnectChat,
  useDisconnectChat,
  useMarkChatRead,
  useSendChatMessage,
} from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const useWorld = () => {
  useChatSync();
  return {
    conversations: useChatConversations(),
    messages: useChatMessages(demoChatIds.general),
    send: useSendChatMessage(),
    markRead: useMarkChatRead(),
    connect: useConnectChat(),
    disconnect: useDisconnectChat(),
  };
};

describe('chat hooks', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
  });
  afterEach(cleanup);

  const start = (client: ChatClient | null) => {
    const current = { client };
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <ChatClientProvider client={current.client}>{children}</ChatClientProvider>
      </QueryClientProvider>
    );
    const view = renderHook(useWorld, { wrapper });
    return {
      ...view,
      use: (next: ChatClient | null) => {
        current.client = next;
        view.rerender();
      },
    };
  };

  const loaded = async () => {
    const view = start(createDemoChatClient());
    await waitFor(() => {
      expect(view.result.current.messages.messages).toHaveLength(5);
      expect(view.result.current.conversations.data).toHaveLength(9);
    });
    return view;
  };

  it('stays idle without a chat client', () => {
    const { result } = start(null);

    expect(result.current.conversations.data).toBeUndefined();
    expect(result.current.conversations.fetchStatus).toBe('idle');
    expect(result.current.messages.messages).toEqual([]);
  });

  it('forgets loaded data when chat is switched off', async () => {
    const view = await loaded();

    view.use(null);

    expect(view.result.current.conversations.data).toBeUndefined();
    expect(queryClient.getQueryData(chatKeys.conversations())).toBeUndefined();
  });

  it('refreshes messages after sending', async () => {
    const { result } = await loaded();

    await act(() =>
      result.current.send.mutateAsync({
        conversationId: demoChatIds.general,
        threadTs: null,
        text: 'Pozriem sa na to.',
        alsoInChannel: false,
      }),
    );

    await waitFor(() => {
      expect(result.current.messages.messages.at(-1)?.text).toBe('Pozriem sa na to.');
    });
  });

  it('clears the unread count at once when a conversation is marked as read', async () => {
    const { result } = await loaded();
    const general = () =>
      result.current.conversations.data?.find((item) => item.id === demoChatIds.general);
    const ts = general()?.latest?.ts ?? '';
    expect(general()?.unreadCount).toBe(2);

    act(() => {
      result.current.markRead.mutate({ conversationId: demoChatIds.general, ts });
    });

    await waitFor(() => {
      expect(general()).toMatchObject({ unreadCount: 0, mentionCount: 0, lastReadTs: ts });
    });
  });

  it('never keeps tokens in the query or mutation cache', async () => {
    const { result } = await loaded();
    const userToken = 'xoxp-1-demo';

    await act(() =>
      result.current.connect.connect({ provider: 'slack', userToken, appToken: 'xapp-1-demo' }),
    );

    const cached = JSON.stringify([
      queryClient
        .getMutationCache()
        .getAll()
        .map((item) => item.state),
      queryClient
        .getQueryCache()
        .getAll()
        .map((item) => item.state),
    ]);
    expect(cached).not.toContain(userToken);
  });

  it('drops everything that belonged to a disconnected workspace', async () => {
    const { result } = await loaded();

    await act(() => result.current.disconnect.mutateAsync(demoChatIds.acme));

    await waitFor(() => {
      expect(result.current.conversations.data).toHaveLength(3);
    });
  });
});
