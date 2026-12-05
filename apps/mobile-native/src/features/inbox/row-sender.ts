import { jiraActorOf } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';

const UNKNOWN_SENDER = 'Neznámy odosielateľ';

const latestSenderOf = (thread: ThreadSummary): string => {
  const sender = thread.lastSender ?? thread.participants[0];
  if (sender === undefined) {
    return UNKNOWN_SENDER;
  }
  const name = sender.name?.trim() ?? '';
  return name === '' ? sender.email : name;
};

export const rowSenderOf = (thread: ThreadSummary): string =>
  jiraActorOf(thread) ?? latestSenderOf(thread);
