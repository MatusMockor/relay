import { z } from 'zod';
import { ChatHttpUrlSchema } from './chat-connection';
import { ChatConnectionIdSchema, ChatExternalIdSchema } from './chat-ids';

export const ChatMemberSchema = z.object({
  id: ChatExternalIdSchema,
  connectionId: ChatConnectionIdSchema,
  displayName: z.string(),
  avatarUrl: ChatHttpUrlSchema.nullable(),
  isBot: z.boolean(),
  isSelf: z.boolean(),
});
export type ChatMember = z.infer<typeof ChatMemberSchema>;
