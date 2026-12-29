import { z } from 'zod';
import { IsoDateTimeSchema } from '../primitives';
import type { ChatConnection } from './chat-connection';
import {
  ChatConnectionIdSchema,
  ChatConversationIdSchema,
  ChatExternalIdSchema,
  ChatTsSchema,
} from './chat-ids';

export const ChatConversationKindSchema = z.enum(['channel', 'privateChannel', 'direct', 'group']);
export type ChatConversationKind = z.infer<typeof ChatConversationKindSchema>;

export const ChatConversationLatestSchema = z.object({
  authorName: z.string(),
  text: z.string(),
  ts: ChatTsSchema,
  sentAt: IsoDateTimeSchema,
});
export type ChatConversationLatest = z.infer<typeof ChatConversationLatestSchema>;

export const ChatConversationSchema = z.object({
  id: ChatConversationIdSchema,
  connectionId: ChatConnectionIdSchema,
  kind: ChatConversationKindSchema,
  name: z.string(),
  topic: z.string().nullable(),
  memberId: ChatExternalIdSchema.nullable(),
  muted: z.boolean(),
  archived: z.boolean(),
  visible: z.boolean(),
  lastReadTs: ChatTsSchema.nullable(),
  latest: ChatConversationLatestSchema.nullable(),
  unreadCount: z.number().int().nonnegative(),
  mentionCount: z.number().int().nonnegative(),
});
export type ChatConversation = z.infer<typeof ChatConversationSchema>;

export const isChatConversationShown = (
  connection: Pick<ChatConnection, 'showAll'>,
  conversation: Pick<ChatConversation, 'visible'>,
): boolean => connection.showAll || conversation.visible;
