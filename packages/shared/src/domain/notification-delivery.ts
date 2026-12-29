import type { NotificationException, NotificationExceptionMode } from './notification-exception';
import type { NotificationMode } from './settings';
import type { ThreadSummary } from './thread';

export type NotificationDelivery = 'silent' | 'digest' | 'immediate';

export interface NotificationPreferences {
  readonly notifications: NotificationMode;
  readonly notificationExceptions: readonly NotificationException[];
}

export type NotificationPolicy = (
  thread: ThreadSummary,
  preferences: NotificationPreferences,
) => NotificationDelivery;

const MODE_DELIVERY: Readonly<Record<NotificationMode, NotificationDelivery>> = {
  off: 'silent',
  digest: 'digest',
  urgent: 'immediate',
};

export const notificationModeDelivery = (mode: NotificationMode): NotificationDelivery =>
  MODE_DELIVERY[mode];

const EXCEPTION_DELIVERY: Readonly<Record<NotificationExceptionMode, NotificationDelivery>> = {
  never: 'silent',
  digest: 'digest',
  always: 'immediate',
};

const RANK: Readonly<Record<NotificationDelivery, number>> = {
  silent: 0,
  digest: 1,
  immediate: 2,
};

const notificationSenderOf = (thread: ThreadSummary): string | null =>
  (thread.lastSender ?? thread.participants[0])?.email.toLowerCase() ?? null;

const matchesNotificationException = (
  thread: ThreadSummary,
  exception: NotificationException,
): boolean => {
  const { target } = exception;
  if (target.kind === 'folder') {
    return thread.labelIds.includes(target.labelId);
  }
  if (target.kind === 'split') {
    return thread.splitIds.includes(target.splitId);
  }
  return notificationSenderOf(thread) === target.email.toLowerCase();
};

export const mostRestrictiveDelivery = (
  deliveries: readonly NotificationDelivery[],
): NotificationDelivery =>
  deliveries.reduce((left, right) => (RANK[right] < RANK[left] ? right : left));

export const resolveNotificationDelivery: NotificationPolicy = (thread, preferences) => {
  if (thread.state !== 'inbox') {
    return 'silent';
  }
  const matched = preferences.notificationExceptions
    .filter((exception) => matchesNotificationException(thread, exception))
    .map((exception) => EXCEPTION_DELIVERY[exception.mode]);
  if (matched.length > 0) {
    return mostRestrictiveDelivery(matched);
  }
  if (thread.splitIds.length > 0) {
    return 'silent';
  }
  return notificationModeDelivery(preferences.notifications);
};
