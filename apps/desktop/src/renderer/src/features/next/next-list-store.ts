import { create } from 'zustand';
import type { NextFilter, NextItem } from './next-item';

export interface ShownItem {
  readonly item: NextItem;
  readonly now: Date;
}

interface NextListState {
  readonly filter: NextFilter;
  readonly newsOnly: boolean;
  readonly order: readonly string[];
  readonly shown: ShownItem | null;
}

const INITIAL: NextListState = { filter: 'all', newsOnly: false, order: [], shown: null };

export const useNextListStore = create<NextListState>(() => INITIAL);

export const selectNextFilter = (filter: NextFilter): void => {
  useNextListStore.setState({ filter, newsOnly: false });
};

export const toggleNewsOnly = (): void => {
  useNextListStore.setState(({ newsOnly }) => ({ newsOnly: !newsOnly }));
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
