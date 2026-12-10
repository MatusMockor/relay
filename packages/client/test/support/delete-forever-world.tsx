import type { MailClient, ThreadListParams } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { createCompletionStore, createToastStore } from '@relay/client/mobile';
import { ClientProvider, queryKeys, useDeleteForever, useThreadDetail } from '@relay/client/react';
import type { ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { testQueryClient } from './mail-actions-client';

const disposers: (() => void)[] = [];

export const disposeDeleteForeverWorlds = (): void => {
  disposers.splice(0).forEach((dispose) => {
    dispose();
  });
};

export const renderDeleteForever = (client: MailClient) => {
  const toasts = createToastStore();
  disposers.push(() => {
    toasts.reset();
  });
  const queryClient = testQueryClient();
  const completions = createCompletionStore();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ClientProvider client={client}>{children}</ClientProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useDeleteForever({ toasts, busy: completions.isBusy }), {
    wrapper,
  });
  const deleteForever = (thread: ThreadSummary): void => {
    act(() => {
      hook.result.current(thread);
    });
  };
  const cacheList = async (params: ThreadListParams): Promise<readonly ThreadSummary[]> => {
    const page = await client.listThreads(params);
    queryClient.setQueryData<ThreadPage>(queryKeys.threadList(params), page);
    return page.items;
  };
  const listed = (params: ThreadListParams): readonly ThreadSummary[] =>
    queryClient.getQueryData<ThreadPage>(queryKeys.threadList(params))?.items ?? [];
  const watchDetail = (threadId: ThreadId) =>
    renderHook(() => useThreadDetail(threadId), { wrapper }).result;
  const messages = (): string[] => toasts.toasts().map(({ message }) => message);
  return { queryClient, toasts, deleteForever, cacheList, listed, watchDetail, messages };
};

export const deleteForeverWorld = (
  gate: (threadId: ThreadId) => Promise<void> = () => Promise.resolve(),
) => {
  const calls: ThreadId[] = [];
  const base = createDemoMailClient({
    deletions: (threadId) => {
      calls.push(threadId);
      return gate(threadId);
    },
  });
  disposers.push(() => {
    base.dispose();
  });
  const rendered = renderDeleteForever(base);
  const cachedTrash = async (view: 'trash' | 'spam' = 'trash'): Promise<ThreadSummary> => {
    const [thread] = await rendered.cacheList({ view });
    expect(thread).toBeDefined();
    const found = thread as ThreadSummary;
    rendered.queryClient.setQueryData(queryKeys.thread(found.id), await base.getThread(found.id));
    return found;
  };
  const listedTrash = (): readonly ThreadSummary[] => rendered.listed({ view: 'trash' });
  return { ...rendered, base, calls, cachedTrash, listedTrash };
};
