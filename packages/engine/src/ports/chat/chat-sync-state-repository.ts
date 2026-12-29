import type { ChatConnectionId, ChatConversationId } from '@relay/shared/domain';
import type { ChatSyncState } from '../../model/chat';

export interface ChatSyncStateRepository {
  find(conversationId: ChatConversationId): Promise<ChatSyncState | null>;
  listByConnection(connectionId: ChatConnectionId): Promise<ChatSyncState[]>;
  save(state: ChatSyncState): Promise<void>;
  delete(conversationId: ChatConversationId): Promise<void>;
}
