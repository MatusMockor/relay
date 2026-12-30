import type { ChatMessageRecord } from '@relay/engine';
import {
  compareChatTs,
  isChatConversationShown,
  type NotificationDelivery,
  notificationModeDelivery,
  type NotificationPreferences,
} from '@relay/shared/domain';
import type { ChatNotificationTarget } from './chat-notification-source';

export type ChatNotificationPreferences = Pick<NotificationPreferences, 'notifications'>;

const isPersonal = ({ conversation }: ChatNotificationTarget): boolean =>
  conversation.kind === 'direct' || conversation.kind === 'group';

export const isUnreadChatMessage = (
  { conversation }: ChatNotificationTarget,
  message: Pick<ChatMessageRecord, 'ts'>,
): boolean =>
  conversation.lastReadTs === null || compareChatTs(message.ts, conversation.lastReadTs) > 0;

export const concernsOwner = (
  target: ChatNotificationTarget,
  message: ChatMessageRecord,
): boolean => {
  if (message.isOwn || message.isSystem || !isUnreadChatMessage(target, message)) {
    return false;
  }
  return isPersonal(target) || message.mentionsSelf;
};

export const resolveChatNotificationDelivery = (
  { connection, conversation }: ChatNotificationTarget,
  preferences: ChatNotificationPreferences,
): NotificationDelivery => {
  if (conversation.muted || conversation.archived) {
    return 'silent';
  }
  if (!isChatConversationShown(connection, conversation)) {
    return 'silent';
  }
  return notificationModeDelivery(preferences.notifications);
};
