import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { createCompletionStore, createToastStore, type ToastStore } from '@relay/client/mobile';
import { ClientProvider, queryKeys, useDeleteForever } from '@relay/client/react';
import type { ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { testQueryClient } from './mail-actions-client';

const worlds: { readonly base: MailClient; readonly toasts: ToastStore }[] = [];

export const disposeDeleteForeverWorlds = (): void => {
  worlds.splice(0).forEach(({ base, toasts }) => {
    toasts.reset();
    base.dispose();
  });
};

export const deleteForeverWorld = (
  gate: (threadId: ThreadId) => Promise<void> = () => Promise.resolve(),
) => {
  const base = createDemoMailClient();
  const toasts = createToastStore();
  worlds.push({ base, toasts });
  const calls: ThreadId[] = [];
  const client: MailClient = {
    ...base,
    deleteThreadForever: async (threadId) => {
      calls.push(threadId);
      await gate(threadId);
      return base.deleteThreadForever(threadId);
    },
  };
  const queryClient = testQueryClient();
  const completions = createCompletionStore();
  const hook = renderHook(() => useDeleteForever({ toasts, busy: completions.isBusy }), {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <ClientProvider client={client}>{children}</ClientProvider>
      </QueryClientProvider>
    ),
  });
  const deleteForever = (thread: ThreadSummary): void => {
    act(() => {
      hook.result.current(thread);
    });
  };
  const cachedTrash = async (view: 'trash' | 'spam' = 'trash'): Promise<ThreadSummary> => {
    const params = { view };
    const page = await base.listThreads(params);
    queryClient.setQueryData<ThreadPage>(queryKeys.threadList(params), page);
    const thread = page.items[0] as ThreadSummary;
    expect(thread).toBeDefined();
    queryClient.setQueryData(queryKeys.thread(thread.id), await base.getThread(thread.id));
    return thread;
  };
  const listedTrash = (): readonly ThreadSummary[] =>
    queryClient.getQueryData<ThreadPage>(queryKeys.threadList({ view: 'trash' }))?.items ?? [];
  const messages = (): string[] => toasts.toasts().map(({ message }) => message);
  return {
    base,
    client,
    calls,
    queryClient,
    toasts,
    deleteForever,
    cachedTrash,
    listedTrash,
    messages,
  };
};
