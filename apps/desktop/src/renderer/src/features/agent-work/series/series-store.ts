import type { AgentRun } from '@relay/shared';
import { create } from 'zustand';

export interface Series {
  readonly runs: readonly AgentRun[];
}

interface SeriesStore {
  readonly series: Series | null;
}

export const useSeriesStore = create<SeriesStore>(() => ({ series: null }));

export const startSeries = (runs: readonly AgentRun[]): void => {
  if (runs.length > 0) {
    useSeriesStore.setState({ series: { runs } });
  }
};
