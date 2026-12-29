import type {
  ChatConnectionId,
  ChatConversationId,
  ChatTs,
  ReadChatFileInput,
  SearchChatInput,
} from '@relay/shared';
import { type QueryKey, skipToken, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { type ChatConversationEntry, shownChatEntries } from '../../../rules/chat-conversations';
import type { ChatClient } from '../../chat/ChatClient';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

const FILE_CACHE_MS = 5 * 60_000;

const useChatQuery = <T>(
  queryKey: QueryKey,
  read: (client: ChatClient) => Promise<T>,
  options: {
    readonly enabled?: boolean;
    readonly staleTime?: number;
    readonly gcTime?: number;
  } = {},
) => {
  const client = useChatClient();
  return useQuery<T>({
    ...options,
    queryKey: client === null ? chatKeys.off() : queryKey,
    queryFn: client === null ? skipToken : () => read(client),
  });
};

export const useChatConnections = () =>
  useChatQuery(chatKeys.connections(), (client) => client.listConnections());

export const useChatConversations = () =>
  useChatQuery(chatKeys.conversations(), (client) => client.listConversations());

export const useChatConversationEntry = (
  conversationId: ChatConversationId,
): ChatConversationEntry | null => {
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  return useMemo(() => {
    const conversation = conversations?.find((item) => item.id === conversationId);
    const connection = connections?.find((item) => item.id === conversation?.connectionId);
    return conversation === undefined || connection === undefined
      ? null
      : { connection, conversation };
  }, [connections, conversations, conversationId]);
};

export const useShownChatEntries = (): readonly ChatConversationEntry[] => {
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  return useMemo(
    () => shownChatEntries(connections ?? [], conversations ?? []),
    [connections, conversations],
  );
};

export const useChatMembers = (connectionId: ChatConnectionId) =>
  useChatQuery(chatKeys.members(connectionId), (client) => client.listMembers(connectionId));

export const useChatCustomEmoji = (connectionId: ChatConnectionId) =>
  useChatQuery(chatKeys.emoji(connectionId), (client) => client.listEmoji(connectionId));

export const useChatThread = (conversationId: ChatConversationId, threadTs: ChatTs) =>
  useChatQuery(chatKeys.thread(conversationId, threadTs), (client) =>
    client.getThread({ conversationId, threadTs }),
  );

export const useChatSearch = (input: SearchChatInput) =>
  useChatQuery(chatKeys.search(input), (client) => client.searchMessages(input), {
    enabled: input.query.trim() !== '',
  });

export const useChatFile = (input: ReadChatFileInput, enabled = true) =>
  useChatQuery(chatKeys.file(input.messageId, input.fileId), (client) => client.readFile(input), {
    enabled,
    staleTime: Infinity,
    gcTime: FILE_CACHE_MS,
  });
