import type { SearchSession } from '@relay/client';
import type { AccountId, ThreadId } from '@relay/shared';
import { type QueryClient, skipToken, useQuery } from '@tanstack/react-query';

export interface SessionDrops {
  readonly accounts: readonly AccountId[];
  readonly threads: readonly ThreadId[];
}

const NO_DROPS: SessionDrops = { accounts: [], threads: [] };

export const searchSessionKeys = {
  all: () => ['mobile', 'search-session'] as const,
  of: (session: string) => ['mobile', 'search-session', session] as const,
};

export const useSessionDrops = (session: string): SessionDrops =>
  useQuery({
    queryKey: searchSessionKeys.of(session),
    queryFn: skipToken,
    initialData: NO_DROPS,
    staleTime: Number.POSITIVE_INFINITY,
  }).data ?? NO_DROPS;

const addDrop = (queryClient: QueryClient, add: (drops: SessionDrops) => SessionDrops): void => {
  queryClient.setQueriesData<SessionDrops>({ queryKey: searchSessionKeys.all() }, (drops) =>
    drops === undefined ? drops : add(drops),
  );
};

export const dropAccountFromSearchSessions = (
  queryClient: QueryClient,
  accountId: AccountId,
): void => {
  addDrop(queryClient, (drops) => ({ ...drops, accounts: [...drops.accounts, accountId] }));
};

export const dropThreadFromSearchSessions = (
  queryClient: QueryClient,
  threadId: ThreadId,
): void => {
  addDrop(queryClient, (drops) => ({ ...drops, threads: [...drops.threads, threadId] }));
};

export const withoutDrops = (session: SearchSession, drops: SessionDrops): SearchSession => {
  if (drops.accounts.length === 0 && drops.threads.length === 0) {
    return session;
  }
  const accounts = new Set<string>(drops.accounts);
  const threads = new Set<string>(drops.threads);
  const kept = (key: string): boolean => {
    const thread = session.threads.get(key);
    return thread !== undefined && !accounts.has(thread.accountId) && !threads.has(thread.id);
  };
  return {
    ...session,
    localKeys: session.localKeys.filter(kept),
    serverKeys: session.serverKeys.filter(kept),
  };
};
