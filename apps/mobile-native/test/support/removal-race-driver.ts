import { LIST_LIMIT, queryKeys } from '@relay/client/react';
import type { AccountId, MailAccount, ThreadPage } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import type { CoreTap } from './core-tap';
import { SERVER_PENDING } from './server-search-driver';

export const SEARCH_CHANNEL = 'local.search.server';
export const LIST_CHANNEL = 'local.threads.list';
export const ACCOUNTS_CHANNEL = 'local.accounts.list';
export const SEARCH_TIMEOUT = { timeout: 30_000, interval: 200 };

const cursorOf = (input: unknown): unknown =>
  typeof input === 'object' && input !== null && 'cursor' in input ? input.cursor : undefined;

export const isNextPage = (input: unknown): boolean => cursorOf(input) !== undefined;

export const isFirstPage = (input: unknown): boolean => cursorOf(input) === undefined;

export const waitForNewServerAnswer = async (tap: CoreTap, before: number): Promise<void> => {
  await waitFor(() => {
    expect(tap.calls(SEARCH_CHANNEL).length).toBeGreaterThan(before);
    expect(screen.queryByText(SERVER_PENDING)).toBeNull();
  }, SEARCH_TIMEOUT);
};

export const cachedThreadAccounts = (queryClient: QueryClient): AccountId[] =>
  queryClient
    .getQueriesData<ThreadPage>({ queryKey: queryKeys.threadLists() })
    .flatMap(([, page]) => page?.items ?? [])
    .map(({ accountId }) => accountId);

export const inboxCursor = (queryClient: QueryClient): string | null | undefined =>
  queryClient.getQueryData<ThreadPage>(queryKeys.threadList({ view: 'inbox', limit: LIST_LIMIT }))
    ?.nextCursor;

const UnscopedSearchSchema = z.object({ requestId: z.string(), q: z.string() }).strict();

export const unscopedSearchesAfter = (tap: CoreTap, before: number): (string | null)[] =>
  tap
    .calls(SEARCH_CHANNEL)
    .slice(before)
    .map((input) => {
      const parsed = UnscopedSearchSchema.safeParse(input);
      return parsed.success ? parsed.data.q : null;
    });

export const cachedAccountIds = (queryClient: QueryClient): AccountId[] | undefined =>
  queryClient.getQueryData<MailAccount[]>(queryKeys.accounts())?.map(({ id }) => id);
