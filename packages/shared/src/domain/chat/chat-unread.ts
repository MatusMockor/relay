import { type ChatTs, compareChatTs } from './chat-ids';
import type { ChatMessage } from './chat-message';

export const isUnreadChatMessage = (
  message: Pick<ChatMessage, 'ts' | 'isOwn' | 'isSystem'>,
  lastReadTs: ChatTs | null,
): boolean =>
  !message.isOwn &&
  !message.isSystem &&
  (lastReadTs === null || compareChatTs(message.ts, lastReadTs) > 0);
