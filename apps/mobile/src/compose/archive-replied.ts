import type { MailClient } from '@relay/client';
import { findCachedThread, queryKeys } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { runningActionOf } from '../mail/actions/action-runs';

export interface RepliedThread {
  readonly id: ThreadId;
  readonly remindAt: string | null;
}

const reminderOf = (thread: ThreadSummary | null): string | null =>
  thread?.state === 'reminder' ? thread.remindAt : null;

export const repliedThread = (queryClient: QueryClient, id: ThreadId): RepliedThread => {
  const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(id));
  return { id, remindAt: reminderOf(detail?.thread ?? findCachedThread(queryClient, id)) };
};

const readSettled = async (client: MailClient, id: ThreadId): Promise<ThreadSummary> => {
  await runningActionOf(client, id);
  const { thread } = await client.getThread(id);
  return runningActionOf(client, id) === null ? thread : readSettled(client, id);
};

const hasNewReminder = async (
  client: MailClient,
  { id, remindAt }: RepliedThread,
): Promise<boolean> => {
  try {
    const current = reminderOf(await readSettled(client, id));
    return current !== null && current !== remindAt;
  } catch {
    return false;
  }
};

export const archiveReplied = async (client: MailClient, replied: RepliedThread): Promise<void> => {
  if (await hasNewReminder(client, replied)) {
    return;
  }
  try {
    await client.applyThreadAction(replied.id, { type: 'archive' });
  } catch {
    return;
  }
};
