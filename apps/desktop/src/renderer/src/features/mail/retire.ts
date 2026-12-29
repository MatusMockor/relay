import { openKeyOf } from '../../state/open-item';
import { useUiStore } from '../../state/ui-store';
import type { ListItem } from './list-items';
import { backToList, openListItem } from './navigation';
import { neighborOf, selectKey } from './selection';

export const retire = (items: readonly ListItem[], key: string): void => {
  const next = neighborOf(items, key);
  const open = openKeyOf(useUiStore.getState());
  if (open === key) {
    if (!openListItem(next)) {
      backToList();
    }
    return;
  }
  if (next !== null) {
    selectKey(next.key);
  }
};
