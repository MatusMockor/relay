import { type ChatConversationEntry, isChatChannel, isChatUnread } from '@relay/client';
import type { ChatConversationId } from '@relay/shared';

export const MAX_SIDEBAR_CONVERSATIONS = 20;

const recency = ({ conversation }: ChatConversationEntry): string => conversation.latest?.ts ?? '';

const byUrgency =
  (openId: ChatConversationId | null) =>
  (left: ChatConversationEntry, right: ChatConversationEntry): number => {
    const open = Number(right.conversation.id === openId) - Number(left.conversation.id === openId);
    const unread =
      Number(isChatUnread(right.conversation)) - Number(isChatUnread(left.conversation));
    return open || unread || recency(right).localeCompare(recency(left));
  };

const byPlace = (left: ChatConversationEntry, right: ChatConversationEntry): number => {
  const channels =
    Number(isChatChannel(right.conversation)) - Number(isChatChannel(left.conversation));
  return channels === 0
    ? left.conversation.name.localeCompare(right.conversation.name, 'sk')
    : channels;
};

export const sidebarConversations = (
  entries: readonly ChatConversationEntry[],
  openId: ChatConversationId | null = null,
): ChatConversationEntry[] =>
  [...entries].sort(byUrgency(openId)).slice(0, MAX_SIDEBAR_CONVERSATIONS).sort(byPlace);
