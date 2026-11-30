import { queryKeys, useClient } from '@relay/client/react';
import type { AutomationId } from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';

export const useAutomationHistory = (automationId: AutomationId | null) => {
  const client = useClient();
  return useQuery({
    queryKey: queryKeys.automationHistory(automationId),
    queryFn: automationId === null ? skipToken : () => client.automationHistory(automationId),
    staleTime: 10_000,
    retry: false,
  });
};
