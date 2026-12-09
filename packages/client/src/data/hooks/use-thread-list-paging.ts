import type { ThreadListParams } from '../MailClient';
import type { ThreadPage } from '@relay/shared';
import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { queryKeys } from './query-keys';
import { useClient } from './client-context';
import { appendPage } from './thread-pages';
import { reconcilePage, whileWatchingChanges } from './thread-changes';
import { threadListParams } from './use-mail-queries';

export interface ListPaging {
  readonly hasMore: boolean;
  readonly loadingMore: boolean;
  readonly failed: boolean;
  readonly loadMore: () => void;
  readonly retry: () => void;
}

export const NO_PAGING: ListPaging = {
  hasMore: false,
  loadingMore: false,
  failed: false,
  loadMore: () => undefined,
  retry: () => undefined,
};

interface PageRequest {
  readonly params: ThreadListParams;
  readonly cursor: string;
}

type PageStatus = 'pending' | 'failed';

type PageStatuses = ReadonlyMap<string, PageStatus>;

const requestKey = (params: ThreadListParams, cursor: string | null): string =>
  hashKey([threadListParams(params), cursor]);

const withStatus = (statuses: PageStatuses, key: string, status: PageStatus | null) => {
  const next = new Map(statuses);
  next.delete(key);
  if (status === null) {
    return next;
  }
  return next.set(key, status);
};

const useMounted = () => {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
};

export const useThreadListPaging = (params: ThreadListParams, page: ThreadPage | undefined) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const cursor = page?.nextCursor ?? null;
  const key = requestKey(params, cursor);
  const started = useRef(new Set<string>());
  const mounted = useMounted();
  const [statuses, setStatuses] = useState<PageStatuses>(() => new Map());
  const { mutateAsync } = useMutation({
    mutationFn: (request: PageRequest): Promise<ThreadPage> =>
      whileWatchingChanges(
        queryClient,
        () => client.listThreads({ ...request.params, cursor: request.cursor }),
        (next, changes) => {
          const fresh = reconcilePage(request.params, next, changes);
          queryClient.setQueryData<ThreadPage>(queryKeys.threadList(request.params), (latest) =>
            appendPage(latest, fresh, request.cursor),
          );
          return fresh;
        },
      ),
  });
  const settle = useCallback(
    (settled: string, status: PageStatus | null) => {
      started.current.delete(settled);
      if (!mounted.current) {
        return;
      }
      setStatuses((latest) => withStatus(latest, settled, status));
    },
    [mounted],
  );
  const status = statuses.get(key);
  const failed = status === 'failed';
  const request = useCallback(
    (allowFailed: boolean) => {
      if (cursor === null || started.current.has(key) || (failed && !allowFailed)) {
        return;
      }
      started.current.add(key);
      setStatuses((latest) => withStatus(latest, key, 'pending'));
      mutateAsync({ params: threadListParams(params), cursor }).then(
        () => {
          settle(key, null);
        },
        () => {
          settle(key, 'failed');
        },
      );
    },
    [cursor, failed, key, mutateAsync, params, settle],
  );
  const loadMore = useCallback(() => {
    request(false);
  }, [request]);
  const retry = useCallback(() => {
    request(true);
  }, [request]);
  return { hasMore: cursor !== null, loadingMore: status === 'pending', failed, loadMore, retry };
};
