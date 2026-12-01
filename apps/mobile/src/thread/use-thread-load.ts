import { useThreadDetail } from '@relay/client/react';
import type { ThreadId } from '@relay/shared';
import { useEffect } from 'react';

export const useThreadLoad = (threadId: ThreadId) => {
  const query = useThreadDetail(threadId);
  const { isPending, isFetching, refetch } = query;
  const interrupted = isPending && !isFetching;
  useEffect(() => {
    if (!interrupted) {
      return;
    }
    void refetch();
  }, [interrupted, refetch]);
  return query;
};
