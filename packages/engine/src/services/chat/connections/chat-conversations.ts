import type { ChatConversation, SetChatConversationVisibleInput } from '@relay/shared/domain';
import { NotFoundError } from '../../../errors';
import type { ChatConversationService, ChatDeps } from '../../../ports/chat';
import type { ChatSessionControl } from '../shared/chat-session-control';

export class ChatConversations implements ChatConversationService {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events'>,
    private readonly sessions: ChatSessionControl,
  ) {}

  list(): Promise<ChatConversation[]> {
    return this.deps.repositories.conversations.list();
  }

  async setVisible({ id, visible }: SetChatConversationVisibleInput): Promise<ChatConversation> {
    const updated = await this.deps.repositories.conversations.setVisible(id, visible);
    if (updated === null) {
      throw new NotFoundError('Chat conversation', id);
    }
    await this.deps.events.publish({ type: 'conversation.changed', conversationId: id });
    this.sessions.refresh(updated.connectionId);
    return updated;
  }
}
