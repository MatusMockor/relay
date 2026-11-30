import { queryKeys, useClient } from '@relay/client/react';
import type { AutomationId } from '@relay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

export const useApplyAutomation = () => {
  const client = useClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (automationId: AutomationId) => client.applyAutomation(automationId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.allMailboxes() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.automationHistories() }),
      ]);
    },
  });
};
