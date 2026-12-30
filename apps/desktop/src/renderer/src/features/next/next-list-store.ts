import { create } from 'zustand';
import type { NextFilter, NextItem } from './next-item';

export interface ShownItem {
  readonly item: NextItem;
  readonly now: Date;
}

interface NextListState {
  readonly filter: NextFilter;
  readonly order: readonly string[];
  readonly shown: ShownItem | null;
}

const INITIAL: NextListState = { filter: 'all', order: [], shown: null };

export const useNextListStore = create<NextListState>(() => INITIAL);

export const selectNextFilter = (filter: NextFilter): void => {
  useNextListStore.setState({ filter });
};

export const rememberNextOrder = (order: readonly string[]): void => {
  useNextListStore.setState({ order });
};

export const showInPreview = (shown: ShownItem | null): void => {
  useNextListStore.setState({ shown });
};

export const resetNextList = (): void => {
  useNextListStore.setState(INITIAL);
};
