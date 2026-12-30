import { useLayoutEffect } from 'react';
import type { NextItem } from './next-item';
import { showInPreview } from './next-list-store';

export const useSharedSelection = (
  items: readonly NextItem[],
  selected: string | null,
  now: Date,
): void => {
  const item = items.find(({ key }) => key === selected);
  useLayoutEffect(() => {
    showInPreview(item === undefined ? null : { item, now });
  }, [item, now]);
  useLayoutEffect(
    () => () => {
      showInPreview(null);
    },
    [],
  );
};
