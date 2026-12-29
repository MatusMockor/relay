import { queryKeys } from '@relay/client/react';
import type { QueryClient } from '@tanstack/react-query';

export const refreshDrafts = (queryClient: QueryClient): void => {
  void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.scheduled() });
};
