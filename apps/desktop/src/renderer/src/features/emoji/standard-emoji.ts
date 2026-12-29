import data from './data/emoji.json';
import { applySkinTone, type SkinTone } from './skin-tone';

export const EMOJI_CATEGORIES = [
  'smileys',
  'people',
  'nature',
  'food',
  'travel',
  'activities',
  'objects',
  'symbols',
  'flags',
] as const;

export type EmojiCategory = (typeof EMOJI_CATEGORIES)[number];

export interface StandardEmoji {
  readonly character: string;
  readonly names: readonly string[];
  readonly lightVariant: string | null;
}

const toEmoji = ([character = '', names = '', lightVariant]: readonly string[]): StandardEmoji => ({
  character,
  names: names.split(' '),
  lightVariant: lightVariant ?? null,
});

const byCategory = new Map(
  EMOJI_CATEGORIES.map((category) => [category, data[category].map(toEmoji)] as const),
);

const byName = new Map(
  [...byCategory.values(), data.components.map(toEmoji)]
    .flat()
    .flatMap((emoji) => emoji.names.map((name) => [name, emoji] as const)),
);

export const standardEmojiIn = (category: EmojiCategory): readonly StandardEmoji[] =>
  byCategory.get(category) ?? [];

export const standardEmojiNamed = (name: string): StandardEmoji | undefined => byName.get(name);

export const characterOf = (emoji: StandardEmoji, tone: SkinTone | null): string => {
  if (tone === null || emoji.lightVariant === null) {
    return emoji.character;
  }
  return applySkinTone(emoji.lightVariant, tone);
};
