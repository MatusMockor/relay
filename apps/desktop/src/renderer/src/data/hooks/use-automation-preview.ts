import { queryKeys, useClient } from '@relay/client/react';
import type { AutomationPreviewBody } from '@relay/shared';
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

export const useAutomationPreview = (body: AutomationPreviewBody | null) => {
  const client = useClient();
  return useQuery({
    queryKey: queryKeys.automationPreview(body),
    queryFn: body === null ? skipToken : () => client.previewAutomation(body),
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
};
