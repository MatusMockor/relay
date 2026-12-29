import { type ChatMessage, deliveredChatText, type SendChatMessageInput } from '@relay/shared';
import { MailClientError, UserFacingError } from '../data/errors';

export const isChatDeliveryUncertain = (error: unknown): boolean => {
  if (error instanceof MailClientError) {
    return error.delivery === 'uncertain' || error.code === 'internal';
  }
  return !(error instanceof UserFacingError);
};

const belongsTo = (message: ChatMessage, threadTs: string | null): boolean => {
  const reply = message.threadTs !== null && message.threadTs !== message.ts;
  return threadTs === null ? !reply : reply && message.threadTs === threadTs;
};

export const findDeliveredChatMessage = (
  messages: readonly ChatMessage[],
  input: SendChatMessageInput,
): ChatMessage | null => {
  const isDelivered = deliveredChatText(input.text);
  const found = messages.find(
    (message) => message.isOwn && belongsTo(message, input.threadTs) && isDelivered(message),
  );
  return found ?? null;
};
