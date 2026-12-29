import type { ChatConversationId, ChatTs } from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatEventPublisher } from '../../../ports/chat';
import { isInChannel, isThreadReply } from './chat-threading';

const affectedViews = (message: ChatMessageRecord): (ChatTs | null)[] => {
  const channel = isInChannel(message) ? [null] : [];
  if (isThreadReply(message)) {
    return [...channel, message.threadTs];
  }
  return message.replyCount > 0 ? [...channel, message.ts] : channel;
};

export const announceMessages = async (
  events: ChatEventPublisher,
  conversationId: ChatConversationId,
  messages: readonly ChatMessageRecord[],
): Promise<void> => {
  for (const threadTs of new Set(messages.flatMap(affectedViews))) {
    await events.publish({ type: 'messages.changed', conversationId, threadTs });
  }
};
