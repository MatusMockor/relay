import {
  EMPTY_SESSION,
  localResults,
  mergeLocal,
  mergeServer,
  type SearchResult,
  type SearchSession,
  serverResults,
} from '@relay/client';
import { scopeParams } from '@relay/client/mobile';
import {
  type ListPaging,
  SERVER_SEARCH_DEBOUNCE_MS,
  type ServerSearchState,
  useServerSearchRequest,
} from '@relay/client/react';
import type { MailAccount, ThreadSummary } from '@relay/shared';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRemovedAccounts, useVisibleAccounts } from '../accounts/use-visible-accounts';
import { useVisibleThreads } from '../accounts/use-visible-threads';
import { useAccountScope } from '../inbox/use-account-scope';
import { useSessionDrops, withoutDrops } from './search-session-drops';
import { useLocalSearch } from './use-local-search';
import { useSettledLocal } from './use-settled-local';

export type LocalSearchStatus = 'loading' | 'failed' | 'ready';

export interface SearchResults {
  readonly local: readonly SearchResult[];
  readonly server: readonly SearchResult[];
  readonly serverState: ServerSearchState;
  readonly localStatus: LocalSearchStatus;
  readonly paging: ListPaging;
  readonly retryLocal: () => void;
  readonly retryServer: () => void;
}

const NO_THREADS: readonly ThreadSummary[] = [];

const accountSetKey = (accounts: readonly MailAccount[]): string =>
  accounts
    .map((account) => account.id)
    .sort()
    .join(',');

const withServer = (
  session: SearchSession,
  query: string,
  state: ServerSearchState,
  settledLocal: ReadonlySet<string> | undefined,
): SearchSession => {
  if (state.status === 'ok' || state.status === 'partial') {
    return mergeServer(session, query, state.threads, settledLocal);
  }
  return session;
};

const withLocalSummaries = (
  session: SearchSession,
  threads: readonly ThreadSummary[],
): SearchSession => {
  if (threads.length === 0) {
    return session;
  }
  const fresh = new Map(session.threads);
  threads.forEach((thread) => fresh.set(thread.id, thread));
  return { ...session, threads: fresh };
};

const localStatusOf = (failed: boolean, loaded: boolean): LocalSearchStatus => {
  if (failed) {
    return 'failed';
  }
  return loaded ? 'ready' : 'loading';
};

export const useSearchResults = (query: string | null): SearchResults => {
  const { scope } = useAccountScope();
  const accounts = useVisibleAccounts();
  const removed = useRemovedAccounts();
  const local = useLocalSearch(query);
  const [retry, setRetry] = useState(0);
  const key = `${query ?? ''}|${scope}|${accountSetKey(accounts)}`;
  const enabled = query !== null && local.settled;
  const serverState = useServerSearchRequest({
    key,
    enabled,
    online: true,
    request: (requestId) => ({ requestId, q: query ?? '', ...scopeParams(scope) }),
    debounceMs: SERVER_SEARCH_DEBOUNCE_MS,
    retry,
  });
  const session = useRef(EMPTY_SESSION);
  const sessionQuery = `${key}|${String(retry)}`;
  const drops = useSessionDrops(sessionQuery);
  const hidden = useMemo(
    () => ({ ...drops, accounts: [...drops.accounts, ...removed] }),
    [drops, removed],
  );
  const localThreads = useVisibleThreads(local.page?.items ?? NO_THREADS);
  const withLocal = mergeLocal(session.current, sessionQuery, localThreads);
  const settledLocal = useSettledLocal(withLocal, enabled && local.page !== undefined);
  const merged = withoutDrops(
    withLocalSummaries(
      withServer(withLocal, sessionQuery, serverState, settledLocal),
      localThreads,
    ),
    hidden,
  );
  useLayoutEffect(() => {
    session.current = merged;
  });
  const retryServer = useCallback(() => {
    setRetry((count) => count + 1);
  }, []);
  return {
    local: localResults(merged),
    server: serverResults(merged),
    serverState,
    localStatus: localStatusOf(local.failed, local.page !== undefined),
    paging: local.paging,
    retryLocal: local.retry,
    retryServer,
  };
};
