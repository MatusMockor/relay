import { z } from 'zod';
import { IsoDateTimeSchema } from '../primitives';
import { ChatHttpUrlSchema } from './chat-connection';
import {
  type ChatConnectionId,
  ChatConnectionIdSchema,
  type ChatConversationId,
  ChatConversationIdSchema,
  ChatExternalIdSchema,
  ChatMessageIdSchema,
  ChatTsSchema,
  parseChatConversationId,
} from './chat-ids';
import { ChatMessageSchema, MAX_CHAT_FILE_BYTES } from './chat-message';
import { ChatReactionNameSchema } from './chat-reaction';

export const MAX_CHAT_PAGE_SIZE = 100;
export const MAX_CHAT_TEXT_LENGTH = 12_000;

const PageLimitSchema = z.number().int().min(1).max(MAX_CHAT_PAGE_SIZE);

export const ChatOutgoingTextSchema = z
  .string()
  .max(MAX_CHAT_TEXT_LENGTH)
  .refine((text) => text.trim() !== '', 'Správa je prázdna');

export const ChatConnectionIdInputSchema = z.object({ id: ChatConnectionIdSchema });
export type ChatConnectionIdInput = z.infer<typeof ChatConnectionIdInputSchema>;

export const ChatConnectionRefInputSchema = z.object({ connectionId: ChatConnectionIdSchema });
export type ChatConnectionRefInput = z.infer<typeof ChatConnectionRefInputSchema>;

export const ChatMessageRefInputSchema = z.object({ messageId: ChatMessageIdSchema });
export type ChatMessageRefInput = z.infer<typeof ChatMessageRefInputSchema>;

export const SetChatConversationVisibleInputSchema = z.object({
  id: ChatConversationIdSchema,
  visible: z.boolean(),
});
export type SetChatConversationVisibleInput = z.infer<typeof SetChatConversationVisibleInputSchema>;

export const ListChatMessagesInputSchema = z.object({
  conversationId: ChatConversationIdSchema,
  before: ChatTsSchema.nullable(),
  limit: PageLimitSchema,
});
export type ListChatMessagesInput = z.infer<typeof ListChatMessagesInputSchema>;

export const ChatMessagePageSchema = z.object({
  messages: z.array(ChatMessageSchema),
  nextBefore: ChatTsSchema.nullable(),
});
export type ChatMessagePage = z.infer<typeof ChatMessagePageSchema>;

export const ChatMessagesAroundInputSchema = z.object({
  conversationId: ChatConversationIdSchema,
  ts: ChatTsSchema,
  limit: PageLimitSchema,
});
export type ChatMessagesAroundInput = z.infer<typeof ChatMessagesAroundInputSchema>;

export const ChatMessagesAroundSchema = ChatMessagePageSchema.extend({ hasNewer: z.boolean() });
export type ChatMessagesAround = z.infer<typeof ChatMessagesAroundSchema>;

export const ChatThreadInputSchema = z.object({
  conversationId: ChatConversationIdSchema,
  threadTs: ChatTsSchema,
});
export type ChatThreadInput = z.infer<typeof ChatThreadInputSchema>;

export const SendChatMessageInputSchema = z.object({
  conversationId: ChatConversationIdSchema,
  threadTs: ChatTsSchema.nullable(),
  text: ChatOutgoingTextSchema,
  alsoInChannel: z.boolean(),
});
export type SendChatMessageInput = z.infer<typeof SendChatMessageInputSchema>;

export const SendChatMessageResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('sent'), message: ChatMessageSchema }),
  z.object({ status: z.literal('uncertain') }),
]);
export type SendChatMessageResult = z.infer<typeof SendChatMessageResultSchema>;

export const EditChatMessageInputSchema = ChatMessageRefInputSchema.extend({
  text: ChatOutgoingTextSchema,
});
export type EditChatMessageInput = z.infer<typeof EditChatMessageInputSchema>;

export const ReactToChatMessageInputSchema = ChatMessageRefInputSchema.extend({
  name: ChatReactionNameSchema,
  active: z.boolean(),
});
export type ReactToChatMessageInput = z.infer<typeof ReactToChatMessageInputSchema>;

export const MarkChatReadInputSchema = z.object({
  conversationId: ChatConversationIdSchema,
  ts: ChatTsSchema,
});
export type MarkChatReadInput = z.infer<typeof MarkChatReadInputSchema>;

export const MarkChatThreadReadInputSchema = ChatThreadInputSchema.extend({ ts: ChatTsSchema });
export type MarkChatThreadReadInput = z.infer<typeof MarkChatThreadReadInputSchema>;

export const ChatPermalinkSchema = z.object({ url: ChatHttpUrlSchema });
export type ChatPermalink = z.infer<typeof ChatPermalinkSchema>;

export const ChatSearchSourceSchema = z.enum(['stored', 'provider']);
export type ChatSearchSource = z.infer<typeof ChatSearchSourceSchema>;

export const isChatSearchAreaValid = ({
  connectionId,
  conversationId,
}: {
  readonly connectionId: ChatConnectionId | null;
  readonly conversationId?: ChatConversationId | undefined;
}): boolean =>
  connectionId === null ||
  conversationId === undefined ||
  parseChatConversationId(conversationId).connectionId === connectionId;

export const SearchChatInputSchema = z
  .object({
    query: z.string().trim().min(1).max(500),
    connectionId: ChatConnectionIdSchema.nullable(),
    conversationId: ChatConversationIdSchema.optional(),
    source: ChatSearchSourceSchema.optional(),
    limit: PageLimitSchema,
  })
  .refine(isChatSearchAreaValid, {
    path: ['conversationId'],
    message: 'Konverzácia nepatrí do zvoleného workspace',
  });
export type SearchChatInput = z.infer<typeof SearchChatInputSchema>;

export const ChatSearchHitSchema = z.object({
  messageId: ChatMessageIdSchema,
  conversationId: ChatConversationIdSchema,
  connectionId: ChatConnectionIdSchema,
  conversationName: z.string(),
  ts: ChatTsSchema,
  threadTs: ChatTsSchema.nullable(),
  authorName: z.string(),
  sentAt: IsoDateTimeSchema,
  text: z.string(),
  permalink: ChatHttpUrlSchema.nullable(),
});
export type ChatSearchHit = z.infer<typeof ChatSearchHitSchema>;

export const ChatSearchAnswerSchema = z.object({
  hits: z.array(ChatSearchHitSchema),
  incomplete: z.boolean(),
});
export type ChatSearchAnswer = z.infer<typeof ChatSearchAnswerSchema>;

export const ReadChatFileInputSchema = ChatMessageRefInputSchema.extend({
  fileId: ChatExternalIdSchema,
});
export type ReadChatFileInput = z.infer<typeof ReadChatFileInputSchema>;

export const ChatFileContentSchema = z.object({
  mimeType: z.string(),
  bytes: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.byteLength <= MAX_CHAT_FILE_BYTES, 'Súbor je väčší ako 25 MB'),
});
export type ChatFileContent = z.infer<typeof ChatFileContentSchema>;
