import type { SearchSession } from '@relay/client';
import type { AccountId } from '@relay/shared';
import { type QueryClient, skipToken, useQuery } from '@tanstack/react-query';

const NO_DROPS: readonly AccountId[] = [];

export const searchSessionKeys = {
  all: () => ['mobile', 'search-session'] as const,
  of: (session: string) => ['mobile', 'search-session', session] as const,
};

export const useSessionDrops = (session: string): readonly AccountId[] =>
  useQuery({
    queryKey: searchSessionKeys.of(session),
    queryFn: skipToken,
    initialData: NO_DROPS,
    staleTime: Number.POSITIVE_INFINITY,
  }).data ?? NO_DROPS;

export const dropFromSearchSessions = (queryClient: QueryClient, accountId: AccountId): void => {
  queryClient.setQueriesData<readonly AccountId[]>(
    { queryKey: searchSessionKeys.all() },
    (drops) => (drops === undefined ? drops : [...drops, accountId]),
  );
};

export const withoutAccounts = (
  session: SearchSession,
  drops: readonly AccountId[],
): SearchSession => {
  if (drops.length === 0) {
    return session;
  }
  const dropped = new Set(drops);
  const kept = (key: string): boolean => {
    const thread = session.threads.get(key);
    return thread !== undefined && !dropped.has(thread.accountId);
  };
  return {
    ...session,
    localKeys: session.localKeys.filter(kept),
    serverKeys: session.serverKeys.filter(kept),
  };
};
