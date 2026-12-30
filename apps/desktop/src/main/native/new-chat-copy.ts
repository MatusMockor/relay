import type { ChatMessageRecord } from '@relay/engine';
import type { ChatConversation } from '@relay/shared/domain';

const MAX_BODY_CHARS = 300;

const placeOf = (conversation: ChatConversation): string =>
  conversation.kind === 'group' ? conversation.name : `#${conversation.name}`;

export const chatNotificationTitle = (
  conversation: ChatConversation,
  message: ChatMessageRecord,
): string => {
  if (conversation.kind === 'direct') {
    return message.authorName;
  }
  return `${message.authorName} - ${placeOf(conversation)}`;
};

export const chatNotificationBody = (message: ChatMessageRecord): string => {
  const text = message.text.trim();
  if (text === '') {
    return message.files.length > 0 ? 'Príloha' : 'Nová správa';
  }
  return text.length <= MAX_BODY_CHARS ? text : `${text.slice(0, MAX_BODY_CHARS)}...`;
};
