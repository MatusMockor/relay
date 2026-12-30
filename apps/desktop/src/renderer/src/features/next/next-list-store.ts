import { create } from 'zustand';
import type { NextFilter } from './next-item';

interface NextListState {
  readonly filter: NextFilter;
  readonly order: readonly string[];
}

const INITIAL: NextListState = { filter: 'all', order: [] };

export const useNextListStore = create<NextListState>(() => INITIAL);

export const selectNextFilter = (filter: NextFilter): void => {
  useNextListStore.setState({ filter });
};

export const rememberNextOrder = (order: readonly string[]): void => {
  useNextListStore.setState({ order });
};

export const resetNextList = (): void => {
  useNextListStore.setState(INITIAL);
};
