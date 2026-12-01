import type { ThreadListParams } from '@relay/client';
import { queryKeys, threadListParams, useThreadList } from '@relay/client/react';
import type { ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect } from 'react';
import { ReminderSheet } from './ReminderSheet';

export interface InboxReminderProps {
  readonly params: ThreadListParams;
  readonly threadId: ThreadId;
  readonly onPick: (thread: ThreadSummary, at: Date) => void;
  readonly onClose: () => void;
}

const inboxThreadIn = (
  page: ThreadPage | undefined,
  { view }: ThreadListParams,
  threadId: ThreadId,
): ThreadSummary | undefined =>
  view === 'inbox'
    ? page?.items.find(({ id, state }) => id === threadId && state === 'inbox')
    : undefined;

export function InboxReminder({ params, threadId, onPick, onClose }: InboxReminderProps) {
  const queryClient = useQueryClient();
  const { data, isPlaceholderData } = useThreadList(params);
  const thread = inboxThreadIn(isPlaceholderData ? undefined : data, params, threadId);
  const missing = thread === undefined;
  useLayoutEffect(() => {
    if (!missing) {
      return;
    }
    onClose();
  }, [missing, onClose]);
  if (thread === undefined) {
    return null;
  }
  const pick = (at: Date): void => {
    const key = queryKeys.threadList(threadListParams(params));
    const current = inboxThreadIn(queryClient.getQueryData<ThreadPage>(key), params, threadId);
    if (current === undefined) {
      return;
    }
    onPick(current, at);
  };
  return <ReminderSheet thread={thread} onPick={pick} onClose={onClose} />;
}
