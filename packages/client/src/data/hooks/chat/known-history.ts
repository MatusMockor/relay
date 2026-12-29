import type { ChatMessage, ChatMessagePage, ChatTs, SendChatMessageInput } from '@relay/shared';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { chatKeys } from './chat-keys';

type ChatTarget = Pick<SendChatMessageInput, 'conversationId' | 'threadTs'>;

export interface KnownChatHistory {
  readonly newestTs: ChatTs | null;
}

const cachedMessages = (
  queryClient: QueryClient,
  { conversationId, threadTs }: ChatTarget,
): readonly ChatMessage[] | undefined => {
  if (threadTs !== null) {
    return queryClient.getQueryData<ChatMessage[]>(chatKeys.thread(conversationId, threadTs));
  }
  return queryClient.getQueryData<InfiniteData<ChatMessagePage>>(
    chatKeys.messageList(conversationId),
  )?.pages[0]?.messages;
};

export const knownChatHistory = (
  queryClient: QueryClient,
  target: ChatTarget,
): KnownChatHistory | null => {
  const messages = cachedMessages(queryClient, target);
  return messages === undefined ? null : { newestTs: messages.at(-1)?.ts ?? null };
};
