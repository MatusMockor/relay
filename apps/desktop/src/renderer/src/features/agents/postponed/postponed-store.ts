import type { AgentOverview, AgentRun } from '@relay/shared';
import { create } from 'zustand';
import { readStored, writeStored } from '../../emoji/stored-value';
import {
  postponedAfterReading,
  type PostponedRuns,
  PostponedRunsSchema,
  withoutPostponedRun,
  withPostponedRun,
} from './postponed-runs';

export const POSTPONED_RUNS_KEY = 'relay.agents.postponed';

interface PostponedState {
  readonly records: PostponedRuns;
  readonly listed: boolean;
}

const NOTHING: PostponedRuns = [];

const stored = (): PostponedState => ({
  records: readStored<PostponedRuns>(POSTPONED_RUNS_KEY, PostponedRunsSchema, NOTHING),
  listed: false,
});

export const usePostponedStore = create<PostponedState>(stored);

const save = (records: PostponedRuns): void => {
  if (records === usePostponedStore.getState().records) {
    return;
  }
  writeStored(POSTPONED_RUNS_KEY, records);
  usePostponedStore.setState({ records });
};

export const reloadPostponedRuns = (): void => {
  usePostponedStore.setState(stored());
};

export const postponeRun = (run: AgentRun, until: Date | null, now: Date): void => {
  save(withPostponedRun(usePostponedStore.getState().records, run, until, now));
};

export const restoreRun = (key: string): void => {
  save(withoutPostponedRun(usePostponedStore.getState().records, key));
};

export const checkPostponedRuns = (overview: AgentOverview, now: Date): void => {
  save(postponedAfterReading(usePostponedStore.getState().records, overview, now));
};

export const togglePostponedList = (): void => {
  usePostponedStore.setState(({ listed }) => ({ listed: !listed }));
};
