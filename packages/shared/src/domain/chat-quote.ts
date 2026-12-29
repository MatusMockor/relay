import { z } from 'zod';
import { ChatConversationIdSchema, ChatMessageIdSchema } from './chat/chat-ids';
import { MessageIdSchema } from './ids';
import { IsoDateTimeSchema } from './primitives';

export const CHAT_QUOTE_LIMIT = 5;
export const CHAT_QUOTE_TEXT_MAX = 16_000;
export const CHAT_QUOTE_CONTEXT = 32;
export const CHAT_QUOTE_LABEL_MAX = 300;

const QuoteLabelSchema = z.string().max(CHAT_QUOTE_LABEL_MAX);

export const ChatQuoteSourceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('mail'),
    messageId: MessageIdSchema,
    subject: QuoteLabelSchema,
    author: QuoteLabelSchema,
    sentAt: IsoDateTimeSchema,
  }),
  z.object({
    kind: z.literal('chat'),
    conversationId: ChatConversationIdSchema,
    messageId: ChatMessageIdSchema,
    conversation: QuoteLabelSchema,
    author: QuoteLabelSchema,
    sentAt: IsoDateTimeSchema,
  }),
]);
export type ChatQuoteSource = z.infer<typeof ChatQuoteSourceSchema>;

export const ChatQuoteSchema = z.object({
  text: z.string().min(1).max(CHAT_QUOTE_TEXT_MAX),
  before: z.string().max(CHAT_QUOTE_CONTEXT),
  after: z.string().max(CHAT_QUOTE_CONTEXT),
  source: ChatQuoteSourceSchema.optional(),
});
export type ChatQuote = z.infer<typeof ChatQuoteSchema>;

export const ChatQuotesSchema = z.array(ChatQuoteSchema).min(1).max(CHAT_QUOTE_LIMIT).optional();
