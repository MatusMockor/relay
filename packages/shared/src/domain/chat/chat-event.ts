import { z } from 'zod';
import { ChatConnectionIdSchema, ChatConversationIdSchema, ChatTsSchema } from './chat-ids';

export const ChatChangeKindSchema = z.enum(['added', 'edited', 'updated', 'removed']);
export type ChatChangeKind = z.infer<typeof ChatChangeKindSchema>;

export const ChangedChatMessageSchema = z.object({
  ts: ChatTsSchema,
  kind: ChatChangeKindSchema,
});
export type ChangedChatMessage = z.infer<typeof ChangedChatMessageSchema>;

export const ChatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('connection.changed'), connectionId: ChatConnectionIdSchema }),
  z.object({ type: z.literal('conversation.changed'), conversationId: ChatConversationIdSchema }),
  z.object({
    type: z.literal('messages.changed'),
    conversationId: ChatConversationIdSchema,
    threadTs: ChatTsSchema.nullable(),
    changes: z.array(ChangedChatMessageSchema).optional(),
  }),
  z.object({ type: z.literal('emoji.changed'), connectionId: ChatConnectionIdSchema }),
  z.object({ type: z.literal('reset') }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;
