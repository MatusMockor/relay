import type { ChatConversationId, ChatTs } from '@relay/shared/domain';

export type ChatThreadReads = ReadonlyMap<ChatTs, ChatTs>;

export interface ChatThreadReadRepository {
  find(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatTs | null>;
  trackedSince(conversationId: ChatConversationId): Promise<string | null>;
  advance(conversationId: ChatConversationId, reads: ChatThreadReads): Promise<boolean>;
  prune(readBefore: ChatTs): Promise<number>;
}
