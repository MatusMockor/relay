import type { ChatConnectionId, ChatConversation, ChatConversationId } from '@relay/shared/domain';
import type { ChatConversationActivity, ChatConversationEntry } from '../../model/chat';

export interface ChatConversationRepository {
  list(): Promise<ChatConversation[]>;
  listByConnection(connectionId: ChatConnectionId): Promise<ChatConversation[]>;
  listUnread(): Promise<ChatConversation[]>;
  findById(id: ChatConversationId): Promise<ChatConversation | null>;
  upsert(entry: ChatConversationEntry): Promise<ChatConversation>;
  replaceDirectory(
    connectionId: ChatConnectionId,
    entries: readonly ChatConversationEntry[],
  ): Promise<void>;
  setVisible(id: ChatConversationId, visible: boolean): Promise<ChatConversation | null>;
  recordActivity(
    id: ChatConversationId,
    activity: ChatConversationActivity,
  ): Promise<ChatConversation | null>;
  deleteWithMessages(id: ChatConversationId): Promise<boolean>;
}
