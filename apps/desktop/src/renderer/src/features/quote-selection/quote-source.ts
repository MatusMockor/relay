import {
  CHAT_QUOTE_LABEL_MAX,
  type ChatMessage,
  type ChatQuoteSource,
  type Message,
} from '@relay/shared';

const labelOf = (text: string): string => text.slice(0, CHAT_QUOTE_LABEL_MAX);

export const mailQuoteSource = ({ id, subject, from, date }: Message): ChatQuoteSource => ({
  kind: 'mail',
  messageId: id,
  subject: labelOf(subject),
  author: labelOf(from?.name ?? from?.email ?? 'Neznámy'),
  sentAt: date,
});

export const chatQuoteSource = (
  { id, conversationId, authorName, sentAt }: ChatMessage,
  conversation: string,
): ChatQuoteSource => ({
  kind: 'chat',
  conversationId,
  messageId: id,
  conversation: labelOf(conversation),
  author: labelOf(authorName),
  sentAt,
});
