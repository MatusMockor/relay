import { useEffect } from 'react';

export interface OlderMessages {
  readonly hasMore: boolean;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly load: () => void;
}

export const NO_OLDER_MESSAGES: OlderMessages = {
  hasMore: false,
  loading: false,
  failed: false,
  load: () => undefined,
};

const LOAD_AHEAD = 12;

export const useOlderMessages = (older: OlderMessages, firstVisible: number): void => {
  const { hasMore, loading, failed, load } = older;
  const near = firstVisible >= 0 && firstVisible < LOAD_AHEAD;
  useEffect(() => {
    if (!near || !hasMore || loading || failed) {
      return;
    }
    load();
  }, [near, hasMore, loading, failed, load]);
};
