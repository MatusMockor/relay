import { useEffect } from 'react';
import { isCurrent, type WorkState } from '../live/work-state';
import { useOpenedWork } from '../work-context';
import { keepRetryOf } from './retry-store';

export const useKeptRetry = (state: WorkState): void => {
  const { work } = useOpenedWork();
  const sourceKey = state.detail?.sourceKey ?? null;
  const retryKey = state.detail?.retry?.key ?? null;
  const current = isCurrent(state) && sourceKey !== null;
  useEffect(() => {
    if (current) {
      keepRetryOf(work, retryKey === null ? null : { sourceKey, retryKey });
    }
  }, [current, retryKey, sourceKey, work]);
};
