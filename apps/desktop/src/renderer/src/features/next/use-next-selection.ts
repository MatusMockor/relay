import { useLayoutEffect, useMemo } from 'react';
import { setUi, useUiStore } from '../../state/ui-store';
import type { NextItem } from './next-item';
import { rememberNextOrder, useNextListStore } from './next-list-store';
import { selectedNextKey } from './next-selection';

export const useNextSelection = (items: readonly NextItem[], settled: boolean): string | null => {
  const chosen = useUiStore((state) => state.nextKey);
  const previous = useNextListStore((state) => state.order);
  const keys = useMemo(() => items.map(({ key }) => key), [items]);
  const selected = selectedNextKey(chosen, previous, keys);
  useLayoutEffect(() => {
    if (!settled || keys.length === 0) {
      return;
    }
    rememberNextOrder(keys);
    setUi({ nextKey: selected });
  }, [keys, selected, settled]);
  return selected;
};
