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
import { isThreadReply } from '../shared/chat-threading';

const MAX_AWAITING_THREADS = 500;

const toItem = (record: ChatMessageRecord): ChatAttentionItem => ({
  message: toChatMessage(record),
  isMention: record.mentionsSelf,
});

const placeOf = (message: ChatMessageRecord): string =>
  isThreadReply(message) ? `${message.conversationId}:${String(message.threadTs)}` : message.id;

const mostImportantFirst = (left: ChatMessageRecord, right: ChatMessageRecord): number =>
  Number(right.mentionsSelf) - Number(left.mentionsSelf) || compareChatTs(right.ts, left.ts);

const oncePerThread = (records: readonly ChatMessageRecord[]): ChatMessageRecord[] => {
  const places = new Map<string, ChatMessageRecord>();
  [...records].sort(mostImportantFirst).forEach((record) => {
    const place = placeOf(record);
    places.set(place, places.get(place) ?? record);
  });
  return [...places.values()];
};

export class ChatAttentionReader {
  constructor(private readonly deps: Pick<ChatDeps, 'repositories'>) {}

  async attention(): Promise<ChatAttentionItem[]> {
    const { conversations, messages } = this.deps.repositories;
    const unread = await this.shownOf(await conversations.listUnread());
    const [personal, mentions, replies] = await Promise.all([
      this.awaitingIn(unread, false),
      this.awaitingIn(unread, true),
      messages.awaitingReplies(MAX_AWAITING_THREADS),
    ]);
    return oncePerThread([...personal, ...mentions, ...replies])
      .sort((left, right) => compareChatTs(right.ts, left.ts))
      .map(toItem);
  }

  private async shownOf(conversations: readonly ChatConversation[]): Promise<ChatConversation[]> {
    const connected = await this.deps.repositories.connections.list();
    const byId = new Map(connected.map((connection) => [connection.id, connection]));
    return conversations.filter((conversation) => {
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
