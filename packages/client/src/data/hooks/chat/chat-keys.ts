import type {
  ChatConnectionId,
  ChatConversationId,
  ChatMessageId,
  ChatTs,
  SearchChatInput,
} from '@relay/shared';

export const chatKeys = {
  all: () => ['chat'] as const,
  off: () => ['chat', 'off'] as const,
  connections: () => ['chat', 'connections'] as const,
  conversations: () => ['chat', 'conversations'] as const,
  attention: () => ['chat', 'conversations', 'attention'] as const,
  members: (connectionId: ChatConnectionId) => ['chat', 'members', connectionId] as const,
  emoji: (connectionId: ChatConnectionId) => ['chat', 'emoji', connectionId] as const,
  conversationMessages: (conversationId: ChatConversationId) =>
    ['chat', 'messages', conversationId] as const,
  messageList: (conversationId: ChatConversationId) =>
    ['chat', 'messages', conversationId, 'list'] as const,
  historyWindows: (conversationId: ChatConversationId) =>
    ['chat', 'messages', conversationId, 'around'] as const,
  threads: (conversationId: ChatConversationId) =>
    ['chat', 'messages', conversationId, 'thread'] as const,
  messagesAround: (conversationId: ChatConversationId, ts: ChatTs) =>
    ['chat', 'messages', conversationId, 'around', ts] as const,
  thread: (conversationId: ChatConversationId, threadTs: ChatTs) =>
    ['chat', 'messages', conversationId, 'thread', threadTs] as const,
  searches: () => ['chat', 'search'] as const,
  storedSearches: () => ['chat', 'search', { source: 'stored' }] as const,
  search: (input: SearchChatInput) => ['chat', 'search', input] as const,
  file: (messageId: ChatMessageId, fileId: string) => ['chat', 'files', messageId, fileId] as const,
};
