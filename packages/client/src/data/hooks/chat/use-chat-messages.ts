import type { ChatConversationId, ChatMessagePage, ChatTs } from '@relay/shared';
import { skipToken, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { ChatClient } from '../../chat/ChatClient';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

export const CHAT_PAGE_SIZE = 50;

export interface ChatHistoryPage extends ChatMessagePage {
  readonly hasNewer: boolean;
}

interface ChatHistoryPlace {
  readonly conversationId: ChatConversationId;
  readonly around: ChatTs | null;
}

const readPage = async (
  client: ChatClient,
  { conversationId, around }: ChatHistoryPlace,
  before: ChatTs | null,
): Promise<ChatHistoryPage> => {
  if (around !== null && before === null) {
    return client.listMessagesAround({ conversationId, ts: around, limit: CHAT_PAGE_SIZE });
  }
  const page = await client.listMessages({ conversationId, before, limit: CHAT_PAGE_SIZE });
  return { ...page, hasNewer: false };
};

const historyKey = ({ conversationId, around }: ChatHistoryPlace) =>
  around === null
    ? chatKeys.messageList(conversationId)
    : chatKeys.messagesAround(conversationId, around);

export const useChatMessages = (
  conversationId: ChatConversationId,
  around: ChatTs | null = null,
) => {
  const client = useChatClient();
  const place = { conversationId, around };
  const query = useInfiniteQuery({
    queryKey: client === null ? chatKeys.off() : historyKey(place),
    queryFn: client === null ? skipToken : ({ pageParam }) => readPage(client, place, pageParam),
    initialPageParam: null as ChatTs | null,
    getNextPageParam: (page) => page.nextBefore,
    networkMode: 'always',
  });
  const pages = query.data?.pages;
  const messages = useMemo(
    () => [...(pages ?? [])].reverse().flatMap((page) => page.messages),
    [pages],
  );
  return {
    messages,
    hasNewer: pages?.[0]?.hasNewer ?? false,
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
    hasOlder: query.hasNextPage,
    loadingOlder: query.isFetchingNextPage,
    olderFailed: query.isFetchNextPageError,
    loadOlder: query.fetchNextPage,
  };
};
