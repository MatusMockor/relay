import { resultCount } from '@relay/client';

export const SECTION_LIMIT = 8;

export interface ShownMatches<Item> {
  readonly items: readonly Item[];
  readonly total: number;
}

export const NO_MATCHES: ShownMatches<never> = { items: [], total: 0 };

export const shownMatches = <Item>(matches: readonly Item[]): ShownMatches<Item> => ({
  items: matches.slice(0, SECTION_LIMIT),
  total: matches.length,
});

export const matchCount = ({ items, total }: ShownMatches<unknown>): string =>
  items.length < total
    ? `prvých ${String(items.length)} z ${String(total)}`
    : resultCount(items.length);
