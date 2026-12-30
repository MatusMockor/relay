import type { AgentRun } from '@relay/shared';
import { create } from 'zustand';
import { parseSeenRuns, type SeenRuns, withSeen } from './seen-runs';

export const SEEN_RUNS_KEY = 'relay.next.seen-runs';

const readSeen = (): SeenRuns => {
  try {
    return parseSeenRuns(window.localStorage.getItem(SEEN_RUNS_KEY));
  } catch {
    return [];
  }
};

const writeSeen = (seen: SeenRuns): void => {
  try {
    window.localStorage.setItem(SEEN_RUNS_KEY, JSON.stringify(seen));
  } catch {
    return;
  }
};

const useSeenRunsStore = create<{ readonly seen: SeenRuns }>(() => ({ seen: readSeen() }));

export const useSeenRuns = (): SeenRuns => useSeenRunsStore((state) => state.seen);

export const reloadSeenRuns = (): void => {
  useSeenRunsStore.setState({ seen: readSeen() });
};

export const rememberOpenedRun = (run: AgentRun, now: Date): void => {
  if (run.state !== 'done') {
    return;
  }
  const seen = withSeen(readSeen(), run, now);
  writeSeen(seen);
  useSeenRunsStore.setState({ seen });
};
