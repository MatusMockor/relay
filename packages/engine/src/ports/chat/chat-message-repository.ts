import type {
  ChatConnectionId,
  ChatConversationId,
  ChatMessageId,
  ChatTs,
} from '@relay/shared/domain';
import type {
  ChatMessageRecord,
  ChatMessageRecordPage,
  ChatSyncState,
  ChatUnreadCounts,
} from '../../model/chat';

export interface ChatMessageBatch {
  readonly conversationId: ChatConversationId;
  readonly messages: readonly ChatMessageRecord[];
  readonly removedIds: readonly ChatMessageId[];
  readonly syncState: ChatSyncState | null;
}

export interface ChatMessagePageQuery {
  readonly conversationId: ChatConversationId;
  readonly before: ChatTs | null;
  readonly limit: number;
}

export interface ChatFollowingMessagesQuery {
  readonly conversationId: ChatConversationId;
  readonly after: ChatTs;
  readonly limit: number;
}

export interface ChatMessageSearchQuery {
  readonly text: string;
  readonly connectionIds: readonly ChatConnectionId[];
  readonly conversationId: ChatConversationId | null;
  readonly limit: number;
}

export interface ChatAwaitingMessagesQuery {
  readonly conversationIds: readonly ChatConversationId[];
  readonly mentionsOnly: boolean;
}

export interface ChatAwaitingRepliesQuery {
  readonly conversationId: ChatConversationId | null;
  readonly limit: number;
}

export interface ChatMessageRepository {
  applyBatch(batch: ChatMessageBatch): Promise<void>;
  findById(id: ChatMessageId): Promise<ChatMessageRecord | null>;
  page(query: ChatMessagePageQuery): Promise<ChatMessageRecordPage>;
  following(query: ChatFollowingMessagesQuery): Promise<ChatMessageRecord[]>;
  thread(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatMessageRecord[]>;
  latest(conversationId: ChatConversationId): Promise<ChatMessageRecord | null>;
  countUnread(conversationId: ChatConversationId, after: ChatTs | null): Promise<ChatUnreadCounts>;
  latestAwaiting(query: ChatAwaitingMessagesQuery): Promise<ChatMessageRecord[]>;
  awaitingReplies(query: ChatAwaitingRepliesQuery): Promise<ChatMessageRecord[]>;
  search(query: ChatMessageSearchQuery): Promise<ChatMessageRecord[]>;
  delete(id: ChatMessageId): Promise<boolean>;
  prune(sentBefore: string): Promise<number>;
}
