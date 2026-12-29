import { sortsAfter, type ThreadPosition } from '@relay/client';
import { positionOf } from './item-position';
import type { ListItem } from './list-items';

export interface ListState {
  readonly items: readonly ListItem[];
  readonly hasMore: boolean;
}

const firstSurvivor = (
  candidates: readonly ListItem[],
  present: ReadonlySet<string>,
): string | null => candidates.find((item) => present.has(item.key))?.key ?? null;

const positionsOf = (items: readonly ListItem[]): ThreadPosition[] =>
  items.flatMap((item) => positionOf(item) ?? []);

const beyondLoadedRange = (
  removed: ListItem,
  previous: readonly ListItem[],
  current: ListState,
): boolean => {
  const position = positionOf(removed);
  if (!current.hasMore || position === null) {
    return false;
  }
  const loaded = positionsOf(current.items);
  if (loaded.length < positionsOf(previous).length) {
    return false;
  }
  const last = loaded.at(-1);
  return last === undefined || sortsAfter(position, last);
};

export const replacementKeyOf = (
  removedKey: string,
  previous: readonly ListItem[],
  current: ListState,
): string | null => {
  const index = previous.findIndex((item) => item.key === removedKey);
  const removed = previous[index];
  if (removed === undefined || beyondLoadedRange(removed, previous, current)) {
    return null;
  }
  const present = new Set(current.items.map((item) => item.key));
  return (
    firstSurvivor(previous.slice(index + 1), present) ??
    firstSurvivor(previous.slice(0, index).reverse(), present)
  );
};
