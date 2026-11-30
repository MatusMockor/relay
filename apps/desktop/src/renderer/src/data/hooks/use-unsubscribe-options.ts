import { queryKeys, useClient } from '@relay/client/react';
import type { ThreadId } from '@relay/shared';
import { useQuery } from '@tanstack/react-query';

export const useUnsubscribeOptions = (threadId: ThreadId) => {
  const client = useClient();
  return useQuery({
    queryKey: queryKeys.unsubscribe(threadId),
    queryFn: () => client.getUnsubscribeOptions(threadId),
  });
};
