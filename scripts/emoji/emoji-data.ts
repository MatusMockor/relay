import { z } from 'zod';

const CATEGORY_BY_GROUP = [
  'smileys',
  'people',
  'components',
  'nature',
  'food',
  'travel',
  'activities',
  'objects',
  'symbols',
  'flags',
] as const;

const LIGHT_TONE = '\u{1F3FB}';
const TONES = [LIGHT_TONE, '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];

export const SourceEmojiSchema = z.object({
  hexcode: z.string(),
  unicode: z.string(),
  group: z.number().int().optional(),
  order: z.number().optional(),
  skins: z.array(z.object({ unicode: z.string() })).optional(),
});

export const SourceShortcodesSchema = z.record(
  z.string(),
  z.union([z.string(), z.array(z.string())]),
);

export type SourceEmoji = z.infer<typeof SourceEmojiSchema>;
export type SourceShortcodes = z.infer<typeof SourceShortcodesSchema>;
export type EmojiRow = readonly string[];
export type EmojiData = Readonly<Record<string, readonly EmojiRow[]>>;

export const lightVariantOf = (emoji: SourceEmoji): string | null => {
  const variants = new Set(emoji.skins?.map((skin) => skin.unicode));
  const uniform = [...variants].filter((variant) =>
    TONES.every((tone) => variants.has(variant.replaceAll(LIGHT_TONE, tone))),
  );
  return uniform.find((variant) => variant.includes(LIGHT_TONE)) ?? null;
};

const rowOf = (emoji: SourceEmoji, names: string | readonly string[]): EmojiRow => {
  const row = [emoji.unicode, [names].flat().join(' ')];
  const light = lightVariantOf(emoji);
  return light === null ? row : [...row, light];
};

export const buildEmojiData = (
  emoji: readonly SourceEmoji[],
  shortcodes: SourceShortcodes,
): EmojiData => {
  const ordered = [...emoji].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const rowsOf = (group: number) =>
    ordered.flatMap((item) => {
      const names = shortcodes[item.hexcode];
      return item.group !== group || names === undefined ? [] : [rowOf(item, names)];
    });
  return Object.fromEntries(
    CATEGORY_BY_GROUP.map((category, group) => [category, rowsOf(group)] as const),
  );
};
