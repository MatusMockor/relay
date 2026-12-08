import type { ThreadListParams } from '@relay/client';
import { scopeParams } from '@relay/client/mobile';
import { type ListPaging, useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import { hashKey } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useAccountScope } from '../inbox/use-account-scope';

export interface LocalSearch {
  readonly page: ThreadPage | undefined;
  readonly settled: boolean;
  readonly failed: boolean;
  readonly paging: ListPaging;
  readonly key: string | null;
  readonly retry: () => void;
}

export const useLocalSearch = (query: string | null): LocalSearch => {
  const { scope } = useAccountScope();
  const params = useMemo<ThreadListParams>(
    () => ({
      view: 'inbox',
      everywhere: true,
      ...scopeParams(scope),
      ...(query === null ? {} : { q: query }),
    }),
    [query, scope],
  );
  const list = useThreadList(params, query !== null);
  const current = query !== null && !list.isPlaceholderData;
  const page = current ? list.data : undefined;
  const paging = useThreadListPaging(params, page);
  const { refetch } = list;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);
  return {
    page,
    settled: current && list.status !== 'pending' && list.isFetchedAfterMount,
    failed: page === undefined && current && list.isError,
    paging,
    key: query === null ? null : hashKey([query, scope]),
    retry,
  };
};
