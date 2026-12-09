import { ClientProvider, type MailActions, useMailActions } from '@relay/client/react';
import {
  createCompletionStore,
  createToastStore,
  type ToastEntry,
  type ToastStore,
} from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { type ActionClientOptions, actionClient, testQueryClient } from './mail-actions-client';

export const NOW = new Date(2026, 10, 30, 10, 15);
export const LATER = new Date(2026, 11, 1, 8);

type View = 'inbox' | 'done' | 'archive' | 'reminders';

const toastStores: ToastStore[] = [];

export const resetToastStores = (): void => {
  toastStores.splice(0).forEach((store) => {
    store.reset();
  });
};

export const mailActionsWorld = (options: ActionClientOptions = {}) => {
  const now = options.now ?? (() => NOW);
  const recorded = actionClient({ ...options, now });
  const queryClient = testQueryClient();
  const toasts = createToastStore();
  toastStores.push(toasts);
  const completions = createCompletionStore();
  const hook = renderHook(() => useMailActions({ toasts, now, busy: completions.isBusy }), {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <ClientProvider client={recorded.client}>{children}</ClientProvider>
      </QueryClientProvider>
    ),
  });
  const run = (work: (actions: MailActions) => void): void => {
    act(() => {
      work(hook.result.current);
    });
  };
  const latestToast = (): ToastEntry | null => toasts.toasts().at(-1) ?? null;
  const undo = (): void => {
    const toast = latestToast();
    expect(toast?.action?.label).toBe('Späť');
    act(() => {
      toasts.runAction(toast?.id ?? 0);
    });
  };
  const stored = async ({ id }: ThreadSummary): Promise<ThreadSummary> =>
    (await recorded.base.getThread(id)).thread;
  const first = async (view: View, unread?: boolean): Promise<ThreadSummary> => {
    const { items } = await recorded.base.listThreads({ view });
    const thread = items.find((item) => unread === undefined || item.unread === unread);
    expect(thread).toBeDefined();
    return thread as ThreadSummary;
  };
  return { ...recorded, ...hook, queryClient, toasts, run, undo, latestToast, stored, first };
};
