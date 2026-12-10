import { queryKeys } from '@relay/client/react';
import type { AccountId, ThreadDetail, ThreadPage } from '@relay/shared';
import type { Query, QueryClient } from '@tanstack/react-query';
import { dropAccountFromSearchSessions } from '../search/search-session-drops';

const LIST_PARAMS_INDEX = 3;

const accountOfList = (query: Query): unknown => {
  const params = query.queryKey[LIST_PARAMS_INDEX];
  if (typeof params !== 'object' || params === null || !('accountId' in params)) {
    return undefined;
  }
  return params.accountId;
};

const dropRowsFromUnscopedLists = (queryClient: QueryClient, accountId: AccountId): void => {
  queryClient.setQueriesData<ThreadPage>(
    { queryKey: queryKeys.threadLists(), predicate: (query) => accountOfList(query) === undefined },
    (page) =>
      page === undefined
        ? page
        : { ...page, items: page.items.filter((thread) => thread.accountId !== accountId) },
  );
};

const removeThreadDetails = (queryClient: QueryClient, accountId: AccountId): void => {
  queryClient
    .getQueriesData<ThreadDetail>({ queryKey: queryKeys.threadDetails() })
    .filter(([, detail]) => detail?.thread.accountId === accountId)
    .forEach(([queryKey]) => {
      queryClient.removeQueries({ queryKey, exact: true });
    });
};

export const evictAccount = async (
  queryClient: QueryClient,
  accountId: AccountId,
): Promise<void> => {
  await queryClient.cancelQueries({ queryKey: queryKeys.threadLists() });
  dropRowsFromUnscopedLists(queryClient, accountId);
  queryClient.removeQueries({
    queryKey: queryKeys.threadLists(),
    predicate: (query) => accountOfList(query) === accountId,
  });
  removeThreadDetails(queryClient, accountId);
  dropAccountFromSearchSessions(queryClient, accountId);
  void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
};
