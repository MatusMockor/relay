import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { actionStartsOf, runningActionOf } from '../../mobile/action-runs';
import type { MailClient } from '../MailClient';
import { queryKeys } from './query-keys';
import { findCachedThread } from './thread-cache';

export const MAX_THREAD_READS = 5;

export interface RepliedThread {
  readonly id: ThreadId;
  readonly remindAt: string | null;
  readonly actionStarts: number;
  readonly actedAfter: boolean;
}

export type ArchiveResult = 'archived' | 'kept' | 'failed';

type ReminderCheck = 'new' | 'none' | 'unknown';

const reminderOf = (thread: ThreadSummary | null): string | null =>
  thread?.state === 'reminder' ? thread.remindAt : null;

export const repliedThread = (
  queryClient: QueryClient,
  client: MailClient,
  id: ThreadId,
): RepliedThread => {
  const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(id));
  return {
    id,
    remindAt: reminderOf(detail?.thread ?? findCachedThread(queryClient, id)),
    actionStarts: actionStartsOf(client, id),
    actedAfter: false,
  };
};

const readSettled = async (
  client: MailClient,
  id: ThreadId,
  readsLeft: number,
): Promise<ThreadSummary | null> => {
  if (readsLeft === 0) {
    return null;
  }
  await runningActionOf(client, id);
  const starts = actionStartsOf(client, id);
  const { thread } = await client.getThread(id);
  const settled = runningActionOf(client, id) === null && actionStartsOf(client, id) === starts;
  return settled ? thread : readSettled(client, id, readsLeft - 1);
};

const actedSince = (client: MailClient, replied: RepliedThread): boolean =>
  replied.actedAfter || actionStartsOf(client, replied.id) !== replied.actionStarts;

const checkReminder = async (
  client: MailClient,
  replied: RepliedThread,
): Promise<ReminderCheck> => {
  const { id, remindAt } = replied;
  try {
    const thread = await readSettled(client, id, MAX_THREAD_READS);
    if (thread === null) {
      return 'unknown';
    }
    const current = reminderOf(thread);
    if (current === null) {
      return 'none';
    }
    return current !== remindAt || actedSince(client, replied) ? 'new' : 'none';
  } catch {
    return 'unknown';
  }
};

const keepsThread = async (client: MailClient, replied: RepliedThread): Promise<boolean> => {
  const check = await checkReminder(client, replied);
  if (check === 'unknown') {
    return actedSince(client, replied);
  }
  return check === 'new';
};

export const archiveReplied = async (
  client: MailClient,
  replied: RepliedThread,
): Promise<ArchiveResult> => {
  if (await keepsThread(client, replied)) {
    return 'kept';
  }
  try {
    await client.applyThreadAction(replied.id, { type: 'archive' });
    return 'archived';
  } catch {
    return 'failed';
  }
};
