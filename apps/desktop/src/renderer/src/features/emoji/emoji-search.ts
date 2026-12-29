import { foldText } from '@relay/client';
import type { EmojiOption } from './emoji-options';
import { slovakKeywordsOf } from './slovak-keywords';

const separatorsToUnderscore = (value: string): string => value.replace(/[\s_-]+/g, '_');

export const normalizeEmojiQuery = (query: string): string =>
  separatorsToUnderscore(foldText(query).trim().replace(/^:|:$/g, ''));

const rankOfName = (name: string, query: string): number => {
  const candidate = separatorsToUnderscore(foldText(name));
  if (candidate === query) {
    return 0;
  }
  if (candidate.startsWith(query)) {
    return 1;
  }
  if (candidate.includes(`_${query}`)) {
    return 2;
  }
  return candidate.includes(query) ? 3 : Infinity;
};

const KEYWORD_OFFSET = 0.5;

const rankOfKeyword = (keyword: string, query: string): number => {
  const rank = rankOfName(keyword, query);
  return rank > 2 ? Infinity : rank + KEYWORD_OFFSET;
};

const rankOf = ({ names }: EmojiOption, query: string): number =>
  Math.min(
    ...names.map((name) => rankOfName(name, query)),
    ...names.flatMap(slovakKeywordsOf).map((keyword) => rankOfKeyword(keyword, query)),
  );

export const searchEmoji = (
  options: readonly EmojiOption[],
  query: string,
): readonly EmojiOption[] => {
  const needle = normalizeEmojiQuery(query);
  if (needle === '') {
    return [];
  }
  return options
    .map((option) => ({
      option,
      rank: rankOf(option, needle),
    }))
    .filter(({ rank }) => rank !== Infinity)
    .sort((a, b) => a.rank - b.rank)
    .map(({ option }) => option);
};
