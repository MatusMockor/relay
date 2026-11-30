import { useQuery } from '@tanstack/react-query';
import { queryKeys, useClient } from '@relay/client/react';

export const useOfflineStats = () => {
  const client = useClient();
  return useQuery({
    queryKey: queryKeys.offlineStats(),
    queryFn: () => client.offlineStats(),
    enabled: client.kind !== 'remote',
  });
};
