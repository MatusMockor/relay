import { type CustomEmoji, customEmojiIndex } from './custom-emoji';
import { emojiFor } from './emoji-for';
import { type SkinTone, withSkinTone } from './skin-tone';
import {
  EMOJI_CATEGORIES,
  type EmojiCategory,
  type StandardEmoji,
  standardEmojiIn,
  standardEmojiNamed,
} from './standard-emoji';

export interface EmojiOption {
  readonly name: string;
  readonly names: readonly string[];
  readonly toned: boolean;
}

const standardOption = (
  emoji: StandardEmoji,
  overridden: ReadonlyMap<string, string>,
): EmojiOption | null => {
  const names = emoji.names.filter((name) => !overridden.has(name));
  const [name] = names;
  return name === undefined ? null : { name, names, toned: emoji.lightVariant !== null };
};

const customOption = (name: string): EmojiOption => ({ name, names: [name], toned: false });

const present = (option: EmojiOption | null): option is EmojiOption => option !== null;

export const customOptions = (customEmoji: readonly CustomEmoji[]): readonly EmojiOption[] =>
  [...customEmojiIndex(customEmoji).keys()]
    .filter((name) => emojiFor(name, customEmoji).kind !== 'unknown')
    .map(customOption);

export const categoryOptions = (
  category: EmojiCategory,
  customEmoji: readonly CustomEmoji[],
): readonly EmojiOption[] => {
  const overridden = customEmojiIndex(customEmoji);
  return standardEmojiIn(category)
    .map((emoji) => standardOption(emoji, overridden))
    .filter(present);
};

export const allOptions = (customEmoji: readonly CustomEmoji[]): readonly EmojiOption[] => [
  ...customOptions(customEmoji),
  ...EMOJI_CATEGORIES.flatMap((category) => categoryOptions(category, customEmoji)),
];

export const optionNamed = (
  name: string,
  customEmoji: readonly CustomEmoji[],
): EmojiOption | null => {
  const overridden = customEmojiIndex(customEmoji);
  if (overridden.has(name)) {
    return emojiFor(name, customEmoji).kind === 'unknown' ? null : customOption(name);
  }
  const emoji = standardEmojiNamed(name);
  return emoji === undefined ? null : standardOption(emoji, overridden);
};

export const pickedName = (option: EmojiOption, tone: SkinTone | null): string =>
  withSkinTone(option.name, option.toned ? tone : null);
