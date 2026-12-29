import { type ChatSearchAnswer, compareChatTs, type SearchChatInput } from '@relay/shared';
import { foldText } from '../../../lib/text';
import { demoPermalink } from './demo-chat-messages';
import type { DemoChatState } from './demo-chat-state';

const wordsOf = (query: string): string[] => foldText(query).split(/\s+/).filter(Boolean);

export const searchDemoMessages = (
  state: DemoChatState,
  { query, connectionId, conversationId, limit }: SearchChatInput,
): ChatSearchAnswer => {
  const words = wordsOf(query);
  const hits = state
    .allMessages()
    .filter(({ text, authorName }) => {
      const content = foldText(`${authorName} ${text}`);
      return words.every((word) => content.includes(word));
    })
    .map((message) => ({ message, conversation: state.conversation(message.conversationId) }))
    .filter(
      ({ conversation }) =>
        (connectionId === null || conversation.connectionId === connectionId) &&
        (conversationId === undefined || conversation.id === conversationId),
    )
    .sort((left, right) => compareChatTs(right.message.ts, left.message.ts))
    .slice(0, limit)
    .map(({ message, conversation }) => ({
      messageId: message.id,
      conversationId: conversation.id,
      connectionId: conversation.connectionId,
      conversationName: conversation.name,
      ts: message.ts,
      threadTs: message.threadTs,
      authorName: message.authorName,
      sentAt: message.sentAt,
      text: message.text,
      permalink: demoPermalink(state, message),
    }));
  return { hits, incomplete: false };
};
