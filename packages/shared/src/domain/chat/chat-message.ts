import { z } from 'zod';
import { IsoDateTimeSchema } from '../primitives';
import { ChatBlockSchema } from './chat-block';
import { ChatHttpUrlSchema } from './chat-connection';
import {
  ChatConversationIdSchema,
  ChatExternalIdSchema,
  ChatMessageIdSchema,
  ChatTsSchema,
} from './chat-ids';
import { ChatReactionSchema } from './chat-reaction';

export const CHAT_RETENTION_DAYS = 30;
export const MAX_CHAT_FILE_BYTES = 25 * 1024 * 1024;

export const ChatFileSchema = z.object({
  id: ChatExternalIdSchema,
  name: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  isImage: z.boolean(),
  externalUrl: ChatHttpUrlSchema.nullable(),
});
export type ChatFile = z.infer<typeof ChatFileSchema>;

export const ChatMessageSchema = z.object({
  id: ChatMessageIdSchema,
  conversationId: ChatConversationIdSchema,
  ts: ChatTsSchema,
  threadTs: ChatTsSchema.nullable(),
  authorId: ChatExternalIdSchema.nullable(),
  authorName: z.string(),
  authorAvatarUrl: ChatHttpUrlSchema.nullable(),
  sentAt: IsoDateTimeSchema,
  editedAt: IsoDateTimeSchema.nullable(),
  text: z.string(),
  blocks: z.array(ChatBlockSchema),
  reactions: z.array(ChatReactionSchema),
  files: z.array(ChatFileSchema),
  replyCount: z.number().int().nonnegative(),
  latestReplyAt: IsoDateTimeSchema.nullable(),
  isOwn: z.boolean(),
  isSystem: z.boolean(),
  alsoInChannel: z.boolean(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;
