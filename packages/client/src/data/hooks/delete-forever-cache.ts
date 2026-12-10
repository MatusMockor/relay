import type { ThreadDeletion, ThreadId, ThreadSummary } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from './query-keys';
import { removeThreadFromLists, writeThreadToLists } from './thread-cache';
import { recordThreadChange } from './thread-changes';

const forgetThread = (queryClient: QueryClient, threadId: ThreadId): void => {
  removeThreadFromLists(queryClient, threadId);
  queryClient.removeQueries({ queryKey: queryKeys.thread(threadId) });
};

const refetchDetail = async (queryClient: QueryClient, threadId: ThreadId): Promise<void> => {
  const queryKey = queryKeys.thread(threadId);
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
};

const keepSurvivor = (queryClient: QueryClient, survivor: ThreadSummary): void => {
  recordThreadChange(queryClient, survivor.id, survivor);
  writeThreadToLists(queryClient, survivor);
  void refetchDetail(queryClient, survivor.id);
};

export const settleDeletion = (
  queryClient: QueryClient,
  { threadId, thread }: ThreadDeletion,
  gone: (threadId: ThreadId) => void,
): void => {
  if (thread !== null && thread.messageCount > 0) {
    keepSurvivor(queryClient, thread);
    return;
  }
  forgetThread(queryClient, threadId);
  gone(threadId);
};

export const refetchMail = (queryClient: QueryClient): void => {
  void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
};
