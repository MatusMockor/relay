import { isNotFound } from '@relay/client';
import { useThreadDetail } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';

export type ReminderThread =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly thread: ThreadSummary }
  | { readonly kind: 'missing' }
  | { readonly kind: 'failed'; readonly retry: () => void };

const LOADING: ReminderThread = { kind: 'loading' };
const MISSING: ReminderThread = { kind: 'missing' };

export const inboxThreadOf = (detail: ThreadDetail | null): ThreadSummary | null =>
  detail?.thread.state === 'inbox' ? detail.thread : null;

export const useReminderThread = (threadId: ThreadId): ReminderThread => {
  const { data, error, isError, refetch } = useThreadDetail(threadId);
  if (data !== undefined) {
    const thread = inboxThreadOf(data);
    return thread === null ? MISSING : { kind: 'ready', thread };
  }
  if (!isError) {
    return LOADING;
  }
  if (isNotFound(error)) {
    return MISSING;
  }
  return {
    kind: 'failed',
    retry: () => {
      void refetch();
    },
  };
};
