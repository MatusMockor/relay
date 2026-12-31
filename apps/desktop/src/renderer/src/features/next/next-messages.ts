import { type ChatConversationEntry, isChatChannel } from '@relay/client';
import {
  type ChatAttentionItem,
  type ChatMessage,
  isChatThreadOnly,
  isUnreadChatMessage,
} from '@relay/shared';
import type { MessageItem } from './next-item';
import { newestFirst } from './next-order';
import { isThreadReply } from './thread-reply';

const messageKeyOf = (message: ChatMessage): string =>
  isThreadReply(message)
    ? `thread:${message.conversationId}:${String(message.threadTs)}`
    : `message:${message.conversationId}`;

const isWaiting = (message: ChatMessage, { conversation }: ChatConversationEntry): boolean =>
  isChatThreadOnly(message) || isUnreadChatMessage(message, conversation.lastReadTs);

const messageItems = (
  attention: readonly ChatAttentionItem[],
  entries: readonly ChatConversationEntry[],
): MessageItem[] => {
  const byId = new Map(entries.map((entry) => [entry.conversation.id, entry]));
  return attention
    .flatMap(({ message, isMention }): MessageItem[] => {
      const entry = byId.get(message.conversationId);
      if (entry === undefined || !isWaiting(message, entry)) {
        return [];
      }
      return [
        {
          kind: 'message',
          key: messageKeyOf(message),
          at: message.sentAt,
          message,
          isMention,
          entry,
        },
      ];
    })
    .sort(newestFirst);
};

const isChannelReply = ({ message, isMention, entry }: MessageItem): boolean =>
  !isMention && isThreadReply(message) && isChatChannel(entry.conversation);

export interface WaitingMessages {
  readonly personal: readonly MessageItem[];
  readonly channelReplies: readonly MessageItem[];
}

export const waitingMessages = (
  attention: readonly ChatAttentionItem[],
  entries: readonly ChatConversationEntry[],
): WaitingMessages => {
  const items = messageItems(attention, entries);
  return {
    personal: items.filter((item) => !isChannelReply(item)),
    channelReplies: items.filter(isChannelReply),
  };
};
