import type { ThreadListParams } from '../MailClient';
import type { ThreadPage } from '@relay/shared';
import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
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

const isRequestFor = (
  request: PageRequest | undefined,
  params: ThreadListParams,
  cursor: string | null,
): boolean =>
  request !== undefined &&
  request.cursor === cursor &&
  hashKey([request.params]) === hashKey([threadListParams(params)]);

export const useThreadListPaging = (params: ThreadListParams, page: ThreadPage | undefined) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const cursor = page?.nextCursor ?? null;
  const started = useRef(false);
  const more = useMutation({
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
    onSettled: () => {
      started.current = false;
    },
  });
  const current = isRequestFor(more.variables, params, cursor);
  const pending = more.isPending && current;
  const failed = more.isError && current;
  const request = useCallback(
    (allowFailed: boolean) => {
      if (cursor === null || started.current || (failed && !allowFailed)) {
        return;
      }
      started.current = true;
      more.mutate({ params: threadListParams(params), cursor });
    },
    [cursor, failed, more, params],
  );
  const loadMore = useCallback(() => {
    request(false);
  }, [request]);
  const retry = useCallback(() => {
    request(true);
  }, [request]);
  return { hasMore: cursor !== null, loadingMore: pending, failed, loadMore, retry };
};
