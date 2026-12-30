import {
  type ChatConnection,
  type ChatConversation,
  isChatConversationShown,
  parseChatConversationId,
} from '@relay/shared';
import { foldText } from '../lib/text';

export interface ChatConversationEntry {
  readonly connection: ChatConnection;
  readonly conversation: ChatConversation;
}

export const isChatChannel = (conversation: Pick<ChatConversation, 'kind'>): boolean =>
  conversation.kind === 'channel' || conversation.kind === 'privateChannel';

export const chatConversationTitle = (
  conversation: Pick<ChatConversation, 'kind' | 'name'>,
): string => (isChatChannel(conversation) ? `#${conversation.name}` : conversation.name);

export const isChatUnread = (
  conversation: Pick<ChatConversation, 'muted' | 'unreadCount' | 'mentionCount'>,
): boolean =>
  conversation.mentionCount > 0 || (!conversation.muted && conversation.unreadCount > 0);

export const chatUnreadBadge = (
  conversation: Pick<ChatConversation, 'kind' | 'muted' | 'unreadCount' | 'mentionCount'>,
): number =>
  isChatChannel(conversation) || conversation.muted
    ? conversation.mentionCount
    : conversation.unreadCount;

export const shownChatEntries = (
  connections: readonly ChatConnection[],
  conversations: readonly ChatConversation[],
): ChatConversationEntry[] => {
  const byId = new Map(connections.map((connection) => [connection.id, connection]));
  return conversations.flatMap((conversation) => {
    const connection = byId.get(conversation.connectionId);
    if (connection === undefined || conversation.archived) {
      return [];
    }
    return isChatConversationShown(connection, conversation) ? [{ connection, conversation }] : [];
  });
};

export const chatEntryMatches = (entry: ChatConversationEntry, query: string): boolean => {
  const needle = foldText(query).trim();
  if (needle === '') {
    return true;
  }
  const { name, latest } = entry.conversation;
  return foldText([name, latest?.authorName ?? '', latest?.text ?? ''].join('\n')).includes(needle);
};

export const chatConversationUrl = ({
  connection,
  conversation,
}: ChatConversationEntry): string => {
  const { externalId } = parseChatConversationId(conversation.id);
  return new URL(`/archives/${externalId}`, connection.workspaceUrl).toString();
};
