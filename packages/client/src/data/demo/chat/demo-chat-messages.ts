import {
  type ChatMessage,
  chatMessageId,
  type ChatMessagePage,
  type ChatMessagesAround,
  type ChatMessagesAroundInput,
  type ChatTs,
  compareChatTs,
  type ListChatMessagesInput,
  type SendChatMessageInput,
} from '@relay/shared';
import { chatConversationUrl } from '../../../rules/chat-conversations';
import { demoBlocks, demoPlainText } from './demo-chat-blocks';
import { demoTs } from './demo-chat-build';
import type { DemoChatState } from './demo-chat-state';

export const isRoot = (message: ChatMessage): boolean =>
  message.threadTs === null || message.threadTs === message.ts || message.alsoInChannel;

const byTs = (left: ChatMessage, right: ChatMessage): number => compareChatTs(left.ts, right.ts);

export const demoMessagePage = (
  state: DemoChatState,
  { conversationId, before, limit }: ListChatMessagesInput,
): ChatMessagePage => {
  state.conversation(conversationId);
  const older = state
    .messagesOf(conversationId)
    .filter(isRoot)
    .filter((message) => before === null || compareChatTs(message.ts, before) < 0)
    .sort(byTs);
  const messages = older.slice(-limit);
  const hasOlder = older.length > messages.length;
  return { messages, nextBefore: hasOlder ? (messages[0]?.ts ?? null) : null };
};

export const demoMessagesAround = (
  state: DemoChatState,
  { conversationId, ts, limit }: ChatMessagesAroundInput,
): ChatMessagesAround => {
  const roots = state.messagesOf(conversationId).filter(isRoot).sort(byTs);
  const older = roots.filter((message) => compareChatTs(message.ts, ts) <= 0);
  const newer = roots.slice(older.length);
  const messages = [...older.slice(-limit), ...newer.slice(0, limit)];
  return {
    messages,
    nextBefore: older.length > limit ? (messages[0]?.ts ?? null) : null,
    hasNewer: newer.length > limit,
  };
};

export const demoThread = (
  state: DemoChatState,
  conversationId: ChatMessage['conversationId'],
  threadTs: ChatTs,
): ChatMessage[] =>
  state
    .messagesOf(conversationId)
    .filter((message) => message.ts === threadTs || message.threadTs === threadTs)
    .sort(byTs);

const nextTs = (messages: readonly ChatMessage[], now: Date): ChatTs => {
  const order = messages.length + 1;
  return demoTs(now.getTime(), order);
};

export const appendDemoMessage = (
  state: DemoChatState,
  input: SendChatMessageInput,
  now: Date,
): ChatMessage => {
  const { connectionId } = state.conversation(input.conversationId);
  const connection = state.connection(connectionId);
  const nameOf = (id: string) => state.nameOf(connectionId, id);
  const existing = state.messagesOf(input.conversationId);
  const ts = nextTs(existing, now);
  const message: ChatMessage = {
    id: chatMessageId(input.conversationId, ts),
    conversationId: input.conversationId,
    ts,
    threadTs: input.threadTs,
    authorId: connection.selfMemberId,
    authorName: connection.selfName,
    authorAvatarUrl: null,
    sentAt: now.toISOString(),
    editedAt: null,
    text: demoPlainText(input.text, nameOf),
    blocks: demoBlocks(input.text, nameOf),
    reactions: [],
    files: [],
    replyCount: 0,
    latestReplyAt: null,
    isOwn: true,
    isSystem: false,
    alsoInChannel: input.alsoInChannel,
  };
  const threaded = existing.map((item) =>
    item.ts === input.threadTs
      ? {
          ...item,
          threadTs: item.ts,
          replyCount: item.replyCount + 1,
          latestReplyAt: message.sentAt,
        }
      : item,
  );
  state.saveMessages(input.conversationId, [...threaded, message]);
  return message;
};

export const removeDemoMessage = (state: DemoChatState, message: ChatMessage): void => {
  const kept = state.messagesOf(message.conversationId).filter((item) => item.id !== message.id);
  const isReply = message.threadTs !== null && message.threadTs !== message.ts;
  state.saveMessages(
    message.conversationId,
    kept.map((item) =>
      isReply && item.ts === message.threadTs
        ? { ...item, replyCount: Math.max(0, item.replyCount - 1) }
        : item,
    ),
  );
};

export const demoPermalink = (state: DemoChatState, message: ChatMessage): string => {
  const conversation = state.conversation(message.conversationId);
  const connection = state.connection(conversation.connectionId);
  return `${chatConversationUrl({ connection, conversation })}/p${message.ts.replace('.', '')}`;
};
