export const SKIN_TONES = [2, 3, 4, 5, 6] as const;

export type SkinTone = (typeof SKIN_TONES)[number];

export interface ToneName {
  readonly name: string;
  readonly tone: SkinTone | null;
}

const TONE_MARK = '::skin-tone-';
const LIGHT_MODIFIER = '\u{1F3FB}';
const MODIFIERS: Readonly<Record<SkinTone, string>> = {
  2: LIGHT_MODIFIER,
  3: '\u{1F3FC}',
  4: '\u{1F3FD}',
  5: '\u{1F3FE}',
  6: '\u{1F3FF}',
};

export const skinToneOf = (value: number | null | undefined): SkinTone | null =>
  SKIN_TONES.find((tone) => tone === value) ?? null;

export const parseToneName = (raw: string): ToneName => {
  const bare = raw.replace(/^:|:$/g, '');
  const mark = bare.indexOf(TONE_MARK);
  if (mark < 0) {
    return { name: bare, tone: null };
  }
  const tone = skinToneOf(Number(bare.slice(mark + TONE_MARK.length)));
  return { name: bare.slice(0, mark), tone };
};

export const withSkinTone = (name: string, tone: SkinTone | null): string =>
  tone === null ? name : `${name}${TONE_MARK}${tone}`;

export const applySkinTone = (lightVariant: string, tone: SkinTone): string =>
  lightVariant.replaceAll(LIGHT_MODIFIER, MODIFIERS[tone]);
