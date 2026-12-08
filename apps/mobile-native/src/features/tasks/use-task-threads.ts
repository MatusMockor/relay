import type { AccountScope, ThreadListParams } from '@relay/client';
import { scopeParams } from '@relay/client/mobile';
import { type ListPaging, useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import { useCallback, useMemo } from 'react';
import { useVisibleThreadPage } from '../accounts/use-visible-threads';

export interface TaskThreads {
  readonly page: ThreadPage | undefined;
  readonly failed: boolean;
  readonly paging: ListPaging;
  readonly retry: () => void;
}

export const useTaskThreads = (scope: AccountScope): TaskThreads => {
  const params = useMemo<ThreadListParams>(
    () => ({ view: 'tasks', ...scopeParams(scope) }),
    [scope],
  );
  const list = useThreadList(params);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(params, page);
  const { refetch } = list;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);
  const visible = useVisibleThreadPage(page);
  return { page: visible, failed: page === undefined && list.isError, paging, retry };
};
