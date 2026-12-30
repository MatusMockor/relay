import type { NextItem } from './next-item';

export const newestFirst = (left: NextItem, right: NextItem): number =>
  Date.parse(right.at) - Date.parse(left.at) || left.key.localeCompare(right.key);
