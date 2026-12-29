import type { ChatConversationId, ChatTs } from '@relay/shared';
import { skipToken, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

export const CHAT_PAGE_SIZE = 50;

export const useChatMessages = (conversationId: ChatConversationId) => {
  const client = useChatClient();
  const query = useInfiniteQuery({
    queryKey: client === null ? chatKeys.off() : chatKeys.messageList(conversationId),
    queryFn:
      client === null
        ? skipToken
        : ({ pageParam }) =>
            client.listMessages({ conversationId, before: pageParam, limit: CHAT_PAGE_SIZE }),
    initialPageParam: null as ChatTs | null,
    getNextPageParam: (page) => page.nextBefore,
  });
  const pages = query.data?.pages;
  const messages = useMemo(
    () => [...(pages ?? [])].reverse().flatMap((page) => page.messages),
    [pages],
  );
  return {
    messages,
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
    hasOlder: query.hasNextPage,
    loadingOlder: query.isFetchingNextPage,
    olderFailed: query.isFetchNextPageError,
    loadOlder: query.fetchNextPage,
  };
};
