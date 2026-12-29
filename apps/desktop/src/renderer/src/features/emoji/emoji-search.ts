import { foldText } from '@relay/client';
import type { EmojiOption } from './emoji-options';

const separatorsToUnderscore = (value: string): string => value.replace(/[\s_-]+/g, '_');

export const normalizeEmojiQuery = (query: string): string =>
  separatorsToUnderscore(foldText(query).trim().replace(/^:|:$/g, ''));

const rankOfName = (name: string, query: string): number => {
  const candidate = separatorsToUnderscore(name.toLowerCase());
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
      rank: Math.min(...option.names.map((name) => rankOfName(name, needle))),
    }))
    .filter(({ rank }) => rank !== Infinity)
    .sort((a, b) => a.rank - b.rank)
    .map(({ option }) => option);
};
