import type { FolderRefreshRequest } from '@relay/shared';
import { useClient } from '@relay/client/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export const REFRESH_SPINNER_CAP_MS = 8_000;

const NO_TIMER = null;

export const usePullToRefresh = (
  request: FolderRefreshRequest,
  afterSync: () => Promise<unknown>,
  capMs: number = REFRESH_SPINNER_CAP_MS,
) => {
  const client = useClient();
  const [refreshing, setRefreshing] = useState(false);
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(NO_TIMER);
  const stop = useCallback(() => {
    attempt.current += 1;
    if (timer.current !== NO_TIMER) {
      clearTimeout(timer.current);
      timer.current = NO_TIMER;
    }
    setRefreshing(false);
  }, []);
  const stopIfCurrent = useCallback(
    (id: number) => {
      if (attempt.current !== id) {
        return;
      }
      stop();
    },
    [stop],
  );
  const refresh = useCallback(() => {
    stop();
    const id = attempt.current;
    setRefreshing(true);
    timer.current = setTimeout(() => {
      stopIfCurrent(id);
    }, capMs);
    void client
      .refreshFolder(request)
      .then(afterSync)
      .catch(() => undefined)
      .finally(() => {
        stopIfCurrent(id);
      });
  }, [client, request, afterSync, capMs, stop, stopIfCurrent]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        stop();
      }
    });
    return () => {
      subscription.remove();
      stop();
    };
  }, [stop]);
  return { refreshing, refresh };
};
