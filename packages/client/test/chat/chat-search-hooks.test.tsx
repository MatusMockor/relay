// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import {
  ChatClientProvider,
  type ChatSearchRequest,
  useChatMessages,
  useProviderChatSearches,
  useStoredChatSearch,
} from '@relay/client/react';
import type { ChatTs, SearchChatInput } from '@relay/shared';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

const REQUEST: ChatSearchRequest = { query: 'kosik', connectionId: null, limit: 20 };

const wrapperFor = (client: ChatClient) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ChatClientProvider client={client}>{children}</ChatClientProvider>
    </QueryClientProvider>
  );
};

describe('chat search hooks', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    cleanup();
  });

  it('asks the store once and each workspace on its own, even without a network', async () => {
    onlineManager.setOnline(false);
    const demo = createDemoChatClient();
    const asked: SearchChatInput[] = [];
    const client: ChatClient = {
      ...demo,
      searchMessages: (input) => {
        asked.push(input);
        return demo.searchMessages(input);
      },
    };
    const { result } = renderHook(
      () => ({
        stored: useStoredChatSearch(REQUEST),
        provided: useProviderChatSearches(REQUEST, [demoChatIds.acme, demoChatIds.severka]),
      }),
      { wrapper: wrapperFor(client) },
    );

    await waitFor(() => {
      expect(result.current.stored.data?.length).toBeGreaterThan(0);
      expect(result.current.provided.map(({ pending }) => pending)).toEqual([false, false]);
    });
    expect(asked.map(({ source, connectionId }) => [source, connectionId])).toEqual([
      ['stored', null],
      ['provider', demoChatIds.acme],
      ['provider', demoChatIds.severka],
    ]);
  });

  it('asks nothing without a request', () => {
    const { result } = renderHook(
      () => ({
        stored: useStoredChatSearch(null),
        provided: useProviderChatSearches(null, [demoChatIds.acme]),
      }),
      { wrapper: wrapperFor(createDemoChatClient()) },
    );

    expect(result.current.stored.fetchStatus).toBe('idle');
    expect(result.current.provided).toEqual([]);
  });

  it('opens the history around one message and returns to the newest', async () => {
    const client = createDemoChatClient();
    const { messages } = await client.listMessages({
      conversationId: demoChatIds.general,
      before: null,
      limit: 50,
    });
    const target = messages[1]?.ts ?? null;
    const view = renderHook(
      ({ around }: { readonly around: ChatTs | null }) =>
        useChatMessages(demoChatIds.general, around),
      { wrapper: wrapperFor(client), initialProps: { around: target } },
    );

    await waitFor(() => {
      expect(view.result.current.messages.map(({ ts }) => ts)).toContain(target);
    });
    view.rerender({ around: null });
    await waitFor(() => {
      expect(view.result.current.messages).toEqual(messages);
    });
    expect(view.result.current.hasNewer).toBe(false);
  });
});
