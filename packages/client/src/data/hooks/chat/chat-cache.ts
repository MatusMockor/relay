import {
  type ChatConnection,
  type ChatConnectionId,
  type ChatConversation,
  type ChatEvent,
  compareChatTs,
  type ChatConversationId,
  type ChatTs,
  type MarkChatReadInput,
} from '@relay/shared';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { invalidateBatched } from '../invalidation-batch';
import { chatKeys } from './chat-keys';
import { touchedChatKeys } from './chat-touched-keys';

const staleKeysOf = (event: ChatEvent): QueryKey[] => {
  if (event.type === 'connection.changed') {
    return [chatKeys.connections(), chatKeys.conversations(), chatKeys.members(event.connectionId)];
  }
  if (event.type === 'conversation.changed') {
    return [chatKeys.conversations()];
  }
  if (event.type === 'messages.changed') {
    const { conversationId } = event;
    return [
      chatKeys.messageList(conversationId),
      chatKeys.threads(conversationId),
      chatKeys.conversations(),
    ];
  }
  if (event.type === 'emoji.changed') {
    return [chatKeys.emoji(event.connectionId)];
  }
  return [chatKeys.all()];
};

export const applyChatEvent = (queryClient: QueryClient, event: ChatEvent): void => {
  [...staleKeysOf(event), ...touchedChatKeys(queryClient, event)].forEach((key) => {
    invalidateBatched(queryClient, key);
  });
};

export const saveCachedChatConnection = (
  queryClient: QueryClient,
  connection: ChatConnection,
): void => {
  queryClient.setQueryData<ChatConnection[]>(chatKeys.connections(), (current) => {
    if (current === undefined) {
      return undefined;
    }
    const known = current.some((item) => item.id === connection.id);
    return known
      ? current.map((item) => (item.id === connection.id ? connection : item))
      : [...current, connection];
  });
};

export const saveCachedChatConversation = (
  queryClient: QueryClient,
  conversation: ChatConversation,
): void => {
  queryClient.setQueryData<ChatConversation[]>(chatKeys.conversations(), (current) =>
    current?.map((item) => (item.id === conversation.id ? conversation : item)),
  );
};

const readUpTo = (conversation: ChatConversation, ts: ChatTs): ChatConversation => {
  if (conversation.lastReadTs !== null && compareChatTs(ts, conversation.lastReadTs) <= 0) {
    return conversation;
  }
  const complete = conversation.latest === null || compareChatTs(conversation.latest.ts, ts) <= 0;
  return complete
    ? { ...conversation, lastReadTs: ts, unreadCount: 0, mentionCount: 0 }
    : { ...conversation, lastReadTs: ts };
};

const cachedChatConversation = (
  queryClient: QueryClient,
  id: ChatConversationId,
): ChatConversation | undefined =>
  queryClient
    .getQueryData<ChatConversation[]>(chatKeys.conversations())
    ?.find((item) => item.id === id);

export const markCachedChatRead = (
  queryClient: QueryClient,
  { conversationId, ts }: MarkChatReadInput,
): (() => void) => {
  const previous = cachedChatConversation(queryClient, conversationId);
  if (previous === undefined) {
    return () => undefined;
  }
  saveCachedChatConversation(queryClient, readUpTo(previous, ts));
  const applied = cachedChatConversation(queryClient, conversationId);
  return () => {
    if (cachedChatConversation(queryClient, conversationId) !== applied) {
      return;
    }
    saveCachedChatConversation(queryClient, previous);
  };
};

export const dropCachedChatConnection = (
  queryClient: QueryClient,
  connectionId: ChatConnectionId,
): void => {
  const owned = (part: unknown): boolean =>
    part === connectionId || (typeof part === 'string' && part.startsWith(`${connectionId}:`));
  queryClient.setQueryData<ChatConnection[]>(chatKeys.connections(), (current) =>
    current?.filter((connection) => connection.id !== connectionId),
  );
  queryClient.setQueryData<ChatConversation[]>(chatKeys.conversations(), (current) =>
    current?.filter((conversation) => conversation.connectionId !== connectionId),
  );
  queryClient.removeQueries({
    queryKey: chatKeys.all(),
    predicate: ({ queryKey }) => queryKey.some(owned),
  });
  queryClient.removeQueries({ queryKey: chatKeys.searches() });
};
