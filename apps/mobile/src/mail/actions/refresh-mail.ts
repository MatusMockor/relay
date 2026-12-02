import { queryKeys } from '@relay/client/react';
import type { ThreadId } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';

export const refreshMail = (queryClient: QueryClient, threadId: ThreadId | null): void => {
  void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
  if (threadId === null) {
    return;
  }
  void queryClient.invalidateQueries({ queryKey: queryKeys.thread(threadId) });
};
