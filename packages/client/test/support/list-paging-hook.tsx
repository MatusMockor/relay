import type { MailClient, ThreadListParams } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { ClientProvider, useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

type ListThreads = MailClient['listThreads'];

export interface Gate {
  open: boolean;
}

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

export interface PagedListProps {
  readonly params: ThreadListParams;
}

const clients: MailClient[] = [];
const queryClients: QueryClient[] = [];

export const isNextPage = ({ cursor }: ThreadListParams): boolean => cursor !== undefined;

export const listClient = (wrap: (list: ListThreads) => ListThreads) => {
  const base = createDemoMailClient();
  clients.push(base);
  const calls: ThreadListParams[] = [];
  const list = wrap((params) => base.listThreads(params));
  const client: MailClient = {
    ...base,
    listThreads: (params): Promise<ThreadPage> => {
      calls.push(params);
      return list(params);
    },
  };
  const cursors = (): readonly string[] => calls.flatMap(({ cursor }) => cursor ?? []);
  return { base, client, cursors };
};

export const pagedBy =
  (limit: number) =>
  (list: ListThreads): ListThreads =>
  (params) =>
    list({ ...params, limit });

export const failingUntil =
  (gate: Gate, message: string) =>
  (list: ListThreads): ListThreads =>
  (params) =>
    !gate.open && isNextPage(params) ? Promise.reject(new Error(message)) : list(params);

export const hold = (): Hold => {
  const latch = { release: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    latch.release = resolve;
  });
  return {
    released,
    release: () => {
      latch.release();
    },
  };
};

export const heldNextPage =
  ({ released }: Hold) =>
  (list: ListThreads): ListThreads =>
  async (params) => {
    if (isNextPage(params)) {
      await released;
    }
    return list(params);
  };

const usePagedList = ({ params }: PagedListProps) => {
  const list = useThreadList(params);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(params, page);
  return { page, paging };
};

export const renderPagedList = (client: MailClient, initial: PagedListProps) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });
  queryClients.push(queryClient);
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ClientProvider client={client}>{children}</ClientProvider>
    </QueryClientProvider>
  );
  return renderHook(usePagedList, { initialProps: initial, wrapper });
};

export const idsOf = (page: ThreadPage | undefined): readonly string[] =>
  (page?.items ?? []).map(({ id }) => id);

export const disposeLists = (): void => {
  queryClients.splice(0).forEach((queryClient) => {
    queryClient.clear();
  });
  clients.splice(0).forEach((client) => {
    client.dispose();
  });
};
