import type { EventHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { NotificationRequest } from '@relay/shared/ipc';
import type { ThreadOpenRequests } from '../native/thread-open-requests';

export const createNotificationStreamHandlers = (
  requests: ThreadOpenRequests,
): IpcStreamHandlers => ({
  'app.notification.opened': (_input, signal) => requests.stream(signal),
});

export const createNotificationInvokeHandlers = (
  notifications: EventHub<NotificationRequest>,
): IpcInvokeHandlers => ({
  'app.notification.show': (input) => {
    notifications.publish(input);
    return { ok: true as const };
  },
});
