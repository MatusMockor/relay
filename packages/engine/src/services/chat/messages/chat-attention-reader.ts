import {
  type ChatAttentionItem,
  chatAttentionReach,
  type ChatConversation,
  compareChatTs,
  isChatConversationShown,
} from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { toChatMessage } from '../shared/chat-message-mapper';

const toItem = (record: ChatMessageRecord): ChatAttentionItem => ({
  message: toChatMessage(record),
  isMention: record.mentionsSelf,
});

export class ChatAttentionReader {
  constructor(private readonly deps: Pick<ChatDeps, 'repositories'>) {}

  async attention(): Promise<ChatAttentionItem[]> {
    const shown = await this.shownUnread();
    const [personal, mentions] = await Promise.all([
      this.awaitingIn(shown, false),
      this.awaitingIn(shown, true),
    ]);
    return [...personal, ...mentions]
      .sort((left, right) => compareChatTs(right.ts, left.ts))
      .map(toItem);
  }

  private async shownUnread(): Promise<ChatConversation[]> {
    const { connections, conversations } = this.deps.repositories;
    const [connected, unread] = await Promise.all([connections.list(), conversations.listUnread()]);
    const byId = new Map(connected.map((connection) => [connection.id, connection]));
    return unread.filter((conversation) => {
      const connection = byId.get(conversation.connectionId);
      return connection !== undefined && isChatConversationShown(connection, conversation);
    });
  }

  private awaitingIn(
    conversations: readonly ChatConversation[],
    mentionsOnly: boolean,
  ): Promise<ChatMessageRecord[]> {
    const reach = mentionsOnly ? 'mentions' : 'everyMessage';
    const conversationIds = conversations
      .filter((conversation) => chatAttentionReach(conversation) === reach)
      .map(({ id }) => id);
    return this.deps.repositories.messages.latestAwaiting({ conversationIds, mentionsOnly });
  }
}
