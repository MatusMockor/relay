import {
  type ChatAttentionItem,
  chatAttentionReach,
  type ChatBlock,
  type ChatConversation,
  type ChatInline,
  type ChatMessage,
  compareChatTs,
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

export const demoAttention = (state: DemoChatState): ChatAttentionItem[] =>
  shownChatEntries(state.listConnections(), state.listConversations())
    .flatMap(({ connection, conversation }) =>
      latestOf(state, conversation, connection.selfMemberId),
    )
    .sort((left, right) => compareChatTs(right.message.ts, left.message.ts));
