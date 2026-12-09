import type { MailClient } from '@relay/client';
import { ClientProvider, queryKeys, useMarkRead, useThreadLoad } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { type ReactNode, StrictMode } from 'react';
import { expect } from 'vitest';
import type { Hold } from './action-gates';
import { type ActionClientOptions, actionClient, testQueryClient } from './mail-actions-client';

export const STALE = { updatedAt: 1 };

const INBOX = { view: 'inbox', limit: 200 } as const;

const useOpenedThread = (threadId: ThreadId, onError: (message: string) => void) => {
  const query = useThreadLoad(threadId);
  useMarkRead(threadId, query.isFetching ? null : (query.data?.thread ?? null), onError);
  return query;
};

export const heldLoad =
  ({ released }: Hold) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id) => {
      await released;
      return client.getThread(id);
    },
  });

export interface MarkReadWorldOptions extends ActionClientOptions {
  readonly wrap?: (client: MailClient) => MailClient;
  readonly strict?: boolean;
}

export const markReadWorld = ({
  wrap = (client) => client,
  strict = false,
  ...options
}: MarkReadWorldOptions = {}) => {
  const recorded = actionClient(options);
  const client = wrap(recorded.client);
  const queryClient = testQueryClient();
  const errors: string[] = [];
  const onError = (message: string): void => {
    errors.push(message);
  };
  const wrapper = ({ children }: { readonly children: ReactNode }) => {
    const tree = (
      <QueryClientProvider client={queryClient}>
        <ClientProvider client={client}>{children}</ClientProvider>
      </QueryClientProvider>
    );
    return strict ? <StrictMode>{tree}</StrictMode> : tree;
  };
  const open = (threadId: ThreadId) =>
    renderHook(() => useOpenedThread(threadId, onError), { wrapper });
  return { ...recorded, queryClient, errors, open };
};

export const findInbox = async (
  client: MailClient,
  unread: boolean,
): Promise<{ readonly detail: ThreadDetail; readonly page: ThreadPage }> => {
  const page = await client.listThreads(INBOX);
  const thread = page.items.find((item) => item.unread === unread);
  expect(thread).toBeDefined();
  const detail = await client.getThread((thread as ThreadSummary).id);
  return { detail: structuredClone(detail), page };
};

export const cacheInbox = (queryClient: QueryClient, page: ThreadPage): void => {
  queryClient.setQueryData<ThreadPage>(queryKeys.threadList(INBOX), page);
};

export const cacheDetail = (
  queryClient: QueryClient,
  detail: ThreadDetail,
  stale = false,
): void => {
  queryClient.setQueryData<ThreadDetail>(
    queryKeys.thread(detail.thread.id),
    detail,
    stale ? STALE : undefined,
  );
};
