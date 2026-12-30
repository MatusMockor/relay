import type { ChatMessageRecord, ChatRepositories } from '@relay/engine';
import type {
  ChatConnection,
  ChatConversation,
  ChatConversationId,
  ChatTs,
} from '@relay/shared/domain';

const RECENT_MESSAGES = 50;

export interface ChatNotificationTarget {
  readonly connection: ChatConnection;
  readonly conversation: ChatConversation;
}

export class ChatNotificationSource {
  constructor(
    private readonly repositories: Pick<
      ChatRepositories,
      'connections' | 'conversations' | 'messages'
    >,
  ) {}

  async target(id: ChatConversationId): Promise<ChatNotificationTarget | null> {
    const conversation = await this.repositories.conversations.findById(id);
    if (conversation === null) {
      return null;
    }
    const connection = await this.repositories.connections.findById(conversation.connectionId);
    return connection === null ? null : { connection, conversation };
  }

  async recent(id: ChatConversationId, threadTs: ChatTs | null): Promise<ChatMessageRecord[]> {
    if (threadTs !== null) {
      return this.repositories.messages.thread(id, threadTs);
    }
    const page = await this.repositories.messages.page({
      conversationId: id,
      before: null,
      limit: RECENT_MESSAGES,
    });
    return page.messages;
  }
}
