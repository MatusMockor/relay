export interface CustomEmoji {
  readonly name: string;
  readonly url: string;
}

const ALIAS_PREFIX = 'alias:';
const IMAGE_URL = /^(https:\/\/|data:image\/)/;

const indexes = new WeakMap<readonly CustomEmoji[], ReadonlyMap<string, string>>();

export const customEmojiIndex = (
  customEmoji: readonly CustomEmoji[],
): ReadonlyMap<string, string> => {
  const known = indexes.get(customEmoji);
  if (known !== undefined) {
    return known;
  }
  const index = new Map(customEmoji.map(({ name, url }) => [name, url]));
  indexes.set(customEmoji, index);
  return index;
};

export const aliasTarget = (url: string): string | null =>
  url.startsWith(ALIAS_PREFIX) ? url.slice(ALIAS_PREFIX.length) : null;

export const isImageUrl = (url: string): boolean => IMAGE_URL.test(url);
