import { useClient } from '@relay/client/react';
import { useCallback, useState } from 'react';

export const usePullToRefresh = (afterSync: () => Promise<unknown>) => {
  const client = useClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => {
    setRefreshing(true);
    void client
      .syncNow()
      .then(afterSync)
      .catch(() => undefined)
      .finally(() => {
        setRefreshing(false);
      });
  }, [client, afterSync]);
  return { refreshing, refresh };
};
