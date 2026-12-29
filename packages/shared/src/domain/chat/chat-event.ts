import { z } from 'zod';
import { ChatConnectionIdSchema, ChatConversationIdSchema, ChatTsSchema } from './chat-ids';

export const ChatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('connection.changed'), connectionId: ChatConnectionIdSchema }),
  z.object({ type: z.literal('conversation.changed'), conversationId: ChatConversationIdSchema }),
  z.object({
    type: z.literal('messages.changed'),
    conversationId: ChatConversationIdSchema,
    threadTs: ChatTsSchema.nullable(),
  }),
  z.object({ type: z.literal('emoji.changed'), connectionId: ChatConnectionIdSchema }),
  z.object({ type: z.literal('reset') }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;
