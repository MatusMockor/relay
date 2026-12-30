import {
  type ChatAttentionItem,
  chatAttentionReach,
  type ChatBlock,
  type ChatConversation,
  type ChatInline,
  type ChatMessage,
  type ChatTs,
  compareChatTs,
  isChatThreadOnly,
  isUnreadChatMessage,
} from '@relay/shared';
import { shownChatEntries } from '../../../rules/chat-conversations';
import { isRoot } from './demo-chat-messages';
import type { DemoChatState } from './demo-chat-state';

const inlinesOf = (block: ChatBlock): readonly ChatInline[] => {
  if (block.type === 'paragraph' || block.type === 'quote') {
    return block.content;
  }
  return block.type === 'list' ? block.items.flat() : [];
};

const mentions = (message: ChatMessage, selfId: string): boolean =>
  message.blocks
    .flatMap(inlinesOf)
    .some(
      (inline) =>
        inline.type === 'broadcast' || (inline.type === 'member' && inline.memberId === selfId),
    );

const isAnswered = (message: ChatMessage, all: readonly ChatMessage[]): boolean => {
  const root = message.threadTs ?? message.ts;
  return all.some(
    (later) =>
      later.isOwn &&
      compareChatTs(later.ts, message.ts) > 0 &&
      (isRoot(later) || later.threadTs === root),
  );
};

const latestOf = (
  state: DemoChatState,
  conversation: ChatConversation,
  selfId: string,
): ChatAttentionItem[] => {
  const all = state.messagesOf(conversation.id);
  const everyMessage = chatAttentionReach(conversation) === 'everyMessage';
  const latest = all
    .filter(isRoot)
    .filter((message) => isUnreadChatMessage(message, conversation.lastReadTs))
    .filter((message) => everyMessage || mentions(message, selfId))
    .filter((message) => !isAnswered(message, all))
    .sort((left, right) => compareChatTs(left.ts, right.ts))
    .at(-1);
  return latest === undefined ? [] : [{ message: latest, isMention: mentions(latest, selfId) }];
};

const waitingReplies = (
  state: DemoChatState,
  conversation: ChatConversation,
  selfId: string,
): ChatAttentionItem[] => {
  const all = state.messagesOf(conversation.id);
  const everyReply = conversation.kind === 'direct' && !conversation.muted;
  const isInvolved = (threadTs: ChatTs): boolean =>
    all.some(({ ts, threadTs: thread, isOwn }) => isOwn && (thread ?? ts) === threadTs);
  const isAnsweredInThread = (message: ChatMessage): boolean =>
    all.some(
      (later) =>
        later.isOwn &&
        later.threadTs === message.threadTs &&
        compareChatTs(later.ts, message.ts) > 0,
    );
  const newest = new Map<ChatTs, ChatAttentionItem>();
  all
    .filter((message) => isChatThreadOnly(message))
    .sort((left, right) => compareChatTs(left.ts, right.ts))
    .forEach((message) => {
      const threadTs = message.threadTs ?? message.ts;
      const isMention = mentions(message, selfId);
      const isExpected = isMention || everyReply || (!conversation.muted && isInvolved(threadTs));
      const isUnread = isUnreadChatMessage(message, state.threadReadTs(conversation.id, threadTs));
      if (!isExpected || !isUnread || isAnsweredInThread(message)) {
        return;
      }
      if (isMention || newest.get(threadTs)?.isMention !== true) {
        newest.set(threadTs, { message, isMention });
      }
    });
  return [...newest.values()];
};

export const demoAttention = (state: DemoChatState): ChatAttentionItem[] =>
  shownChatEntries(state.listConnections(), state.listConversations())
    .flatMap(({ connection, conversation }) => [
      ...latestOf(state, conversation, connection.selfMemberId),
      ...waitingReplies(state, conversation, connection.selfMemberId),
    ])
    .sort((left, right) => compareChatTs(right.message.ts, left.message.ts));
