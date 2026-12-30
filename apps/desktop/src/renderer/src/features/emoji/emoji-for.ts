import { aliasTarget, type CustomEmoji, customEmojiIndex, isImageUrl } from './custom-emoji';
import { parseToneName, type SkinTone, skinToneOf } from './skin-tone';
import { characterOf, standardEmojiNamed } from './standard-emoji';

export type ResolvedEmoji =
  | { readonly kind: 'character'; readonly character: string }
  | { readonly kind: 'image'; readonly url: string }
  | { readonly kind: 'unknown' };

const MAX_ALIAS_STEPS = 10;
const UNKNOWN: ResolvedEmoji = { kind: 'unknown' };

const standard = (name: string, tone: SkinTone | null): ResolvedEmoji => {
  const emoji = standardEmojiNamed(name);
  return emoji === undefined ? UNKNOWN : { kind: 'character', character: characterOf(emoji, tone) };
};

export const emojiFor = (
  name: string,
  customEmoji: readonly CustomEmoji[],
  skinTone?: number | null,
): ResolvedEmoji => {
  const custom = customEmojiIndex(customEmoji);
  const seen = new Set<string>();
  let current = parseToneName(name);
  let tone = current.tone ?? skinToneOf(skinTone);
  while (seen.size < MAX_ALIAS_STEPS) {
    const url = seen.has(current.name) ? undefined : custom.get(current.name);
    if (url === undefined) {
      return standard(current.name, tone);
    }
    const target = aliasTarget(url);
    if (target === null) {
      return isImageUrl(url) ? { kind: 'image', url } : UNKNOWN;
    }
    seen.add(current.name);
    current = parseToneName(target);
    tone ??= current.tone;
  }
  return UNKNOWN;
};
