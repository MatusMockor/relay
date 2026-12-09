import type { AccountScope, MailClient } from '@relay/client';
import { createCompletionStore, createToastStore, scopeParams } from '@relay/client/mobile';
import { ClientProvider } from '@relay/client/react';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, onTestFinished } from 'vitest';
import {
  listTaskThreads,
  taskClient,
  type TaskClientOptions,
  UNREAD_TASK,
} from './task-completion-client';
import { type CompletionView, useCompletionView } from './task-completion-view';

export interface WorldOptions extends TaskClientOptions {
  readonly wrap?: (client: MailClient) => MailClient;
}

export interface ViewProps {
  readonly scope: AccountScope;
}

export const testQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });

export const providers =
  (queryClient: QueryClient, client: MailClient) =>
  ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ClientProvider client={client}>{children}</ClientProvider>
    </QueryClientProvider>
  );

export const idsOf = (threads: readonly ThreadSummary[] | undefined): ThreadId[] =>
  (threads ?? []).map(({ id }) => id);

export const without = (
  threads: readonly ThreadSummary[],
  ...removed: readonly (ThreadSummary | undefined)[]
): ThreadSummary[] => threads.filter((thread) => removed.every((item) => item?.id !== thread.id));

export const renderCompletion = async ({
  wrap = (client) => client,
  ...options
}: WorldOptions = {}) => {
  const recorded = taskClient(options);
  const client = wrap(recorded.client);
  const now = options.now ?? (() => new Date());
  const queryClient = testQueryClient();
  const toasts = createToastStore();
  const completions = createCompletionStore();
  const items = structuredClone(await listTaskThreads(recorded.base));
  expect(items.length).toBeGreaterThan(3);
  const renders: CompletionView[] = [];
  const wrapper = providers(queryClient, client);
  const hook = renderHook(
    ({ scope }: ViewProps): CompletionView => {
      const view = useCompletionView({ toasts, completions, now }, scopeParams(scope));
      renders.push(view);
      return view;
    },
    { wrapper, initialProps: { scope: 'all' } },
  );
  onTestFinished(() => {
    hook.unmount();
    toasts.reset();
    queryClient.clear();
    recorded.base.dispose();
  });
  const shownIds = (): ThreadId[] => idsOf(hook.result.current.shown);
  const expectShown = async (threads: readonly ThreadSummary[]): Promise<void> => {
    await waitFor(() => {
      expect(shownIds()).toEqual(idsOf(threads));
    });
  };
  await expectShown(items);
  const thread = items.find(({ id }) => id === UNREAD_TASK);
  expect(thread?.unread).toBe(true);
  const rowOf = (id: ThreadId = UNREAD_TASK): ThreadSummary => {
    const row = hook.result.current.shown?.find((shown) => shown.id === id);
    expect(row).toBeDefined();
    return row as ThreadSummary;
  };
  const check = (id: ThreadId = UNREAD_TASK): void => {
    const row = rowOf(id);
    act(() => {
      hook.result.current.complete(row);
    });
  };
  const record = (seen: (view: CompletionView) => boolean) => (): (() => boolean[]) => {
    const start = renders.length - 1;
    return () =>
      renders
        .slice(start)
        .map(seen)
        .filter((value, index, all) => index === 0 || all[index - 1] !== value);
  };
  const recordPresence = record((view) => idsOf(view.shown).includes(UNREAD_TASK));
  const recordBusy = record((view) => view.phases.has(UNREAD_TASK));
  const busyShown = (id: ThreadId = UNREAD_TASK): boolean => hook.result.current.phases.has(id);
  const stored = async (id: ThreadId = UNREAD_TASK): Promise<ThreadSummary> =>
    structuredClone((await recorded.base.getThread(id)).thread);
  return {
    ...recorded,
    client,
    wrapper,
    hook,
    queryClient,
    toasts,
    completions,
    items,
    thread: thread as ThreadSummary,
    shownIds,
    expectShown,
    rowOf,
    check,
    recordPresence,
    recordBusy,
    busyShown,
    stored,
  };
};

export type CompletionWorld = Awaited<ReturnType<typeof renderCompletion>>;
