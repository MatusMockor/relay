import { fuzzyScore } from '@relay/client';

export interface Match<Item> {
  readonly item: Item;
  readonly score: number;
}

const WORD_MATCH = 45;
const LOOSE_MATCH = 15;

export const bestMatches = <Item>(
  items: readonly Item[],
  textOf: (item: Item) => string,
  query: string,
): readonly Match<Item>[] => {
  const ranked = items
    .map((item) => ({ item, score: fuzzyScore(query, textOf(item)) }))
    .filter(({ score }) => score >= LOOSE_MATCH)
    .sort((left, right) => right.score - left.score);
  const exact = ranked.filter(({ score }) => score >= WORD_MATCH);
  return exact.length > 0 ? exact : ranked;
};
