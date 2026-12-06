import { mailListParams } from '@relay/client/mobile';
import { queryKeys, threadListParams, useThreadList } from '@relay/client/react';
import type { ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAccountScope } from '../inbox/use-account-scope';

export interface ReminderThread {
  readonly thread: ThreadSummary | undefined;
  readonly missing: boolean;
  readonly latest: () => ThreadSummary | undefined;
}

const inboxThreadIn = (page: ThreadPage | undefined, threadId: ThreadId) =>
  page?.items.find(({ id, state }) => id === threadId && state === 'inbox');

export const useReminderThread = (threadId: ThreadId): ReminderThread => {
  const queryClient = useQueryClient();
  const { scope } = useAccountScope();
  const params = useMemo(() => mailListParams({ view: 'inbox', scope, splitId: null }), [scope]);
  const { data, isPlaceholderData, isError } = useThreadList(params);
  const page = isPlaceholderData ? undefined : data;
  const thread = inboxThreadIn(page, threadId);
  const settled = page !== undefined || (isError && !isPlaceholderData);
  const latest = (): ThreadSummary | undefined =>
    inboxThreadIn(
      queryClient.getQueryData<ThreadPage>(queryKeys.threadList(threadListParams(params))),
      threadId,
    );
  return { thread, missing: settled && thread === undefined, latest };
};
