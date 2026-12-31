import type { AgentOverview, AgentRun } from '@relay/shared';
import { create } from 'zustand';
import { runKeyOf } from '../agents/run-key';
import {
  parseSeenRuns,
  type SeenMemory,
  type SeenRuns,
  seenAfterReading,
  withOpenedUnread,
  withSeen,
} from './seen-runs';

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

const storedMemory = (): SeenMemory => ({ seen: readSeen(), followed: new Set() });

const useSeenRunsStore = create<SeenMemory>(storedMemory);

export const useSeenRuns = (): SeenRuns => useSeenRunsStore((state) => state.seen);

export const reloadSeenRuns = (): void => {
  useSeenRunsStore.setState(storedMemory());
};

export const markRunOpened = (run: AgentRun, now: Date): void => {
  if (run.state !== 'done') {
    return;
  }
  const { seen, followed } = useSeenRunsStore.getState();
  const next = withSeen(seen, run, now);
  writeSeen(next);
  useSeenRunsStore.setState({ seen: next, followed: new Set([...followed, runKeyOf(run)]) });
};

export const markUnreadRunOpened = (key: string, now: Date): void => {
  const next = withOpenedUnread(useSeenRunsStore.getState().seen, key, now);
  writeSeen(next);
  useSeenRunsStore.setState({ seen: next });
};

export const checkSeenRuns = (overview: AgentOverview): void => {
  const memory = useSeenRunsStore.getState();
  const next = seenAfterReading(memory, overview);
  if (next.seen !== memory.seen) {
    writeSeen(next.seen);
  }
  useSeenRunsStore.setState(next);
};
