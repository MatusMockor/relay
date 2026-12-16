import { queryKeys, useClient } from '@relay/client/react';
import type { ThreadDetail, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAppServices } from '../../app/app-services';
import { mailPageQueryOptions } from './use-mail-page';

const PREFETCH_STALE_MS = 15_000;

export const usePrefetchThread = () => {
  const client = useClient();
  const { pages } = useAppServices();
  const queryClient = useQueryClient();
  return useCallback(
    (threadId: ThreadId): void => {
      const key = queryKeys.thread(threadId);
      void queryClient
        .prefetchQuery({
          queryKey: key,
          queryFn: () => client.getThread(threadId),
          staleTime: PREFETCH_STALE_MS,
        })
        .then(() => {
          const detail = queryClient.getQueryData<ThreadDetail>(key);
          const last = detail?.messages.at(-1);
          if (last === undefined) {
            return;
          }
          void queryClient.prefetchQuery(mailPageQueryOptions(pages, last, false));
        });
    },
    [client, pages, queryClient],
  );
};
