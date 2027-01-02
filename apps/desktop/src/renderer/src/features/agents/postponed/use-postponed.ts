import type { AgentOverview } from '@relay/shared';
import { useMemo } from 'react';
import { runKeyOf } from '../run-key';
import { useMinute } from '../use-minute';
import { postponedRecord } from './postponed-runs';
import { usePostponedStore } from './postponed-store';

export type RunKeys = ReadonlySet<string>;

const NONE: RunKeys = new Set();

export const usePostponedKeys = (overview: AgentOverview): RunKeys => {
  const records = usePostponedStore((state) => state.records);
  const now = useMinute();
  return useMemo(() => {
    const keys = overview
      .flatMap(({ runs }) => runs)
      .filter((run) => postponedRecord(records, run, now) !== null)
      .map(runKeyOf);
    return keys.length === 0 ? NONE : new Set(keys);
  }, [now, overview, records]);
};

export const useWithoutPostponed = (overview: AgentOverview): AgentOverview => {
  const keys = usePostponedKeys(overview);
  return useMemo(
    () =>
      keys.size === 0
        ? overview
        : overview.map((snapshot) => ({
            ...snapshot,
            runs: snapshot.runs.filter((run) => !keys.has(runKeyOf(run))),
          })),
    [keys, overview],
  );
};
