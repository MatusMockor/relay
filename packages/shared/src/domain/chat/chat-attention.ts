import { z } from 'zod';
import type { ChatConversation } from './chat-conversation';
import { type ChatMessage, ChatMessageSchema } from './chat-message';

export const ChatAttentionItemSchema = z.object({
  message: ChatMessageSchema,
  isMention: z.boolean(),
});
export type ChatAttentionItem = z.infer<typeof ChatAttentionItemSchema>;

export const isChatThreadOnly = ({
  ts,
  threadTs,
  alsoInChannel,
}: Pick<ChatMessage, 'ts' | 'threadTs' | 'alsoInChannel'>): boolean =>
  threadTs !== null && threadTs !== ts && !alsoInChannel;

export type ChatAttentionReach = 'everyMessage' | 'mentions';

export const chatAttentionReach = ({
  kind,
  muted,
}: Pick<ChatConversation, 'kind' | 'muted'>): ChatAttentionReach =>
  !muted && (kind === 'direct' || kind === 'group') ? 'everyMessage' : 'mentions';
