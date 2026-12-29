import { type ChatConversationEntry, isChatChannel, isChatUnread } from '@relay/client';

export const MAX_SIDEBAR_CONVERSATIONS = 20;

const recency = ({ conversation }: ChatConversationEntry): string => conversation.latest?.ts ?? '';

const byUrgency = (left: ChatConversationEntry, right: ChatConversationEntry): number => {
  const unread = Number(isChatUnread(right.conversation)) - Number(isChatUnread(left.conversation));
  return unread === 0 ? recency(right).localeCompare(recency(left)) : unread;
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
): ChatConversationEntry[] =>
  [...entries].sort(byUrgency).slice(0, MAX_SIDEBAR_CONVERSATIONS).sort(byPlace);
