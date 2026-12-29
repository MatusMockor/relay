import {
  ChatConnectionIdSchema,
  ChatConversationSchema,
  ChatMessagePageSchema,
  ChatMessageSchema,
  ChatSearchHitSchema,
  ChatThreadInputSchema,
  ListChatMessagesInputSchema,
  SearchChatInputSchema,
} from '@relay/shared/domain';
import { z } from 'zod';

export const CHAT_SOCKET_METHODS = [
  'chat.listConversations',
  'chat.getMessages',
  'chat.getThread',
  'chat.search',
] as const;
export type ChatSocketMethodName = (typeof CHAT_SOCKET_METHODS)[number];

export const CHAT_SOCKET_SCHEMAS = {
  'chat.listConversations': {
    params: z.object({
      connectionId: ChatConnectionIdSchema.nullable(),
      name: z.string().nullable(),
      unreadOnly: z.boolean(),
      limit: z.number().int().min(1).max(200),
    }),
    result: z.object({
      workspaces: z.array(z.object({ id: ChatConnectionIdSchema, workspaceName: z.string() })),
      conversations: z.array(ChatConversationSchema),
      truncated: z.boolean(),
    }),
  },
  'chat.getMessages': {
    params: ListChatMessagesInputSchema,
    result: ChatMessagePageSchema.extend({ conversation: ChatConversationSchema }).nullable(),
  },
  'chat.getThread': {
    params: ChatThreadInputSchema,
    result: z
      .object({ conversation: ChatConversationSchema, messages: z.array(ChatMessageSchema) })
      .nullable(),
  },
  'chat.search': {
    params: SearchChatInputSchema,
    result: z.object({
      hits: z.array(ChatSearchHitSchema),
      incomplete: z.boolean(),
      unavailableConnectionIds: z.array(ChatConnectionIdSchema),
    }),
  },
} as const satisfies Record<ChatSocketMethodName, { params: z.ZodType; result: z.ZodType }>;
