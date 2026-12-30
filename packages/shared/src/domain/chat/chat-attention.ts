import { z } from 'zod';
import type { ChatConversation } from './chat-conversation';
import { ChatMessageSchema } from './chat-message';

export const ChatAttentionItemSchema = z.object({
  message: ChatMessageSchema,
  isMention: z.boolean(),
});
export type ChatAttentionItem = z.infer<typeof ChatAttentionItemSchema>;

export type ChatAttentionReach = 'everyMessage' | 'mentions';

export const chatAttentionReach = ({
  kind,
  muted,
}: Pick<ChatConversation, 'kind' | 'muted'>): ChatAttentionReach =>
  !muted && (kind === 'direct' || kind === 'group') ? 'everyMessage' : 'mentions';
