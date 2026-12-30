import type {
  ChatConnectionId,
  ChatConversation,
  ChatConversationId,
  ChatCustomEmoji,
  ChatMember,
  ChatMessageId,
  ChatTs,
} from '@relay/shared/domain';
import type { ChatConnectionRecord, ChatMessageRecord, ChatSyncState } from '../../../src';

export class MemoryChatTables {
  readonly connections = new Map<ChatConnectionId, ChatConnectionRecord>();
  readonly conversations = new Map<ChatConversationId, ChatConversation>();
  readonly messages = new Map<ChatMessageId, ChatMessageRecord>();
  readonly members = new Map<string, ChatMember>();
  readonly emoji = new Map<ChatConnectionId, readonly ChatCustomEmoji[]>();
  readonly syncStates = new Map<ChatConversationId, ChatSyncState>();
  readonly threadReads = new Map<ChatConversationId, Map<ChatTs, ChatTs>>();

  dropConversation(id: ChatConversationId): boolean {
    [...this.messages.values()]
      .filter((message) => message.conversationId === id)
      .forEach((message) => this.messages.delete(message.id));
    this.syncStates.delete(id);
    this.threadReads.delete(id);
    return this.conversations.delete(id);
  }

  dropConnection(id: ChatConnectionId): boolean {
    [...this.conversations.values()]
      .filter((conversation) => conversation.connectionId === id)
      .forEach((conversation) => this.dropConversation(conversation.id));
    [...this.members]
      .filter(([, member]) => member.connectionId === id)
      .forEach(([key]) => this.members.delete(key));
    this.emoji.delete(id);
    return this.connections.delete(id);
  }
}
