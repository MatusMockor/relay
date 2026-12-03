import { EventHub } from '@relay/local-runtime';
import {
  type NotificationException,
  type NotificationMode,
  resolveNotificationDelivery,
} from '@relay/shared/domain';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { type MailNotification, NewMailNotifier } from '../../../src/main/native/new-mail-notifier';
import { ManualTime } from './manual-time';
import { createTestLogger } from './memory-log-sink';

export const setupNotifierWith = (
  mode: () => Promise<NotificationMode>,
  exceptions: readonly NotificationException[] = [],
) => {
  const time = new ManualTime('2026-11-15T08:00:00.000Z');
  const hub = new EventHub<RealtimeEvent>();
  const shown: MailNotification[] = [];
  const log = createTestLogger();
  const notifier = new NewMailNotifier({
    hub,
    presenter: { show: (notification) => shown.push(notification) },
    preferences: async () => ({
      notifications: await mode(),
      notificationExceptions: exceptions,
    }),
    policy: resolveNotificationDelivery,
    clock: time,
    timers: time,
    logger: log.logger,
    digestIntervalMs: 60_000,
  });
  notifier.start();
  return { time, hub, shown, notifier, log };
};

export const setupNotifier = (
  mode: NotificationMode,
  exceptions: readonly NotificationException[] = [],
) => setupNotifierWith(() => Promise.resolve(mode), exceptions);

export const pendingMode = () => {
  let resolve: (mode: NotificationMode) => void = () => undefined;
  let calls = 0;
  const lookup = () => {
    calls += 1;
    return new Promise<NotificationMode>((done) => {
      resolve = done;
    });
  };
  const answer = (mode: NotificationMode) => {
    resolve(mode);
  };
  return { lookup, answer, calls: () => calls };
};
