import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { actionStartsOf, runningActionOf } from '../../mobile/action-runs';
import { MailClientError } from '../errors';
import type { MailClient } from '../MailClient';
import { queryKeys } from './query-keys';
import { findCachedThread } from './thread-cache';
import { serializedThreadAction } from './thread-action-queue';

export const MAX_THREAD_READS = 5;

export interface RepliedThread {
  readonly id: ThreadId;
  readonly remindAt: string | null;
  readonly actionStarts: number;
  readonly actedAfter: boolean;
}

export type ArchiveResult = 'archived' | 'kept' | 'failed';

export type ArchiveGuard = () => Promise<boolean>;

export const alwaysWanted: ArchiveGuard = () => Promise.resolve(true);

interface CheckedThread {
  readonly thread: ThreadSummary;
  readonly starts: number;
}

interface Decision {
  readonly keep: boolean;
  readonly starts: number;
}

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
): Promise<CheckedThread | null> => {
  if (readsLeft === 0) {
    return null;
  }
  await runningActionOf(client, id);
  const starts = actionStartsOf(client, id);
  const { thread } = await client.getThread(id);
  const settled = runningActionOf(client, id) === null && actionStartsOf(client, id) === starts;
  return settled ? { thread, starts } : readSettled(client, id, readsLeft - 1);
};

const actedSince = (client: MailClient, replied: RepliedThread): boolean =>
  replied.actedAfter || actionStartsOf(client, replied.id) !== replied.actionStarts;

const hasNewReminder = (replied: RepliedThread, checked: CheckedThread): boolean => {
  const current = reminderOf(checked.thread);
  if (current === null) {
    return false;
  }
  return (
    current !== replied.remindAt || replied.actedAfter || checked.starts !== replied.actionStarts
  );
};

const GONE = 'gone';

const isGone = (error: unknown): boolean =>
  error instanceof MailClientError && error.code === 'not_found';

const readChecked = async (
  client: MailClient,
  id: ThreadId,
): Promise<CheckedThread | typeof GONE | null> => {
  try {
    return await readSettled(client, id, MAX_THREAD_READS);
  } catch (error) {
    return isGone(error) ? GONE : null;
  }
};

const decide = async (client: MailClient, replied: RepliedThread): Promise<Decision> => {
  const checked = await readChecked(client, replied.id);
  if (checked === GONE) {
    return { keep: true, starts: replied.actionStarts };
  }
  if (checked === null) {
    return { keep: actedSince(client, replied), starts: replied.actionStarts };
  }
  return { keep: hasNewReminder(replied, checked), starts: checked.starts };
};

const archiveUnlessActed = (
  client: MailClient,
  id: ThreadId,
  starts: number,
  stillWanted: ArchiveGuard,
): Promise<ArchiveResult> =>
  serializedThreadAction(client, id, async () => {
    if (!(await stillWanted()) || actionStartsOf(client, id) !== starts) {
      return 'kept';
    }
    try {
      await client.applyThreadAction(id, { type: 'archive' });
      return 'archived';
    } catch (error) {
      return isGone(error) ? 'kept' : 'failed';
    }
  });

export const archiveReplied = async (
  client: MailClient,
  replied: RepliedThread,
  stillWanted: ArchiveGuard = alwaysWanted,
): Promise<ArchiveResult> => {
  const { keep, starts } = await decide(client, replied);
  if (keep) {
    return 'kept';
  }
  return archiveUnlessActed(client, replied.id, starts, stillWanted);
};
