const KEPT_IN_TEXT =
  '[0-9#*]\\uFE0F?\\u20E3|(?<=\\p{Extended_Pictographic})\\uFE0F|(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\uFE0F])\\u200D(?=\\p{Extended_Pictographic})|\\u00A0|\\u202F';
const UNSEEN =
  '(?![ \\n\\t])[\\p{Cc}\\p{Cf}\\p{Zs}\\p{Zl}\\p{Zp}\\p{Default_Ignorable_Code_Point}\\p{Co}\\p{Cn}\\p{Cs}\\u2800]';
const HIDDEN_IN_TEXT = new RegExp(`(${KEPT_IN_TEXT})|${UNSEEN}`, 'gu');
const HIDDEN = new RegExp(UNSEEN, 'gu');
const LONG_GAP = / {8,}/g;
const UNCLEAR_GAP = /^ +| +$| {2,}/gm;
const EMPTY_LINES = /\n(?: *\n){2,}/g;
const INLINE_LENGTH = 90;

const codeOf = (character: string): string =>
  `⟨U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`;

const tabsIn = (text: string): string => text.replaceAll('\t', '⟨tab⟩');

const gapOf = (gap: string): string => `⟨medzery: ${String(gap.length)}⟩`;

const linesIn = (gap: string): number => gap.split('\n').length - 2;

export const visibleText = (text: string): string =>
  text
    .replace(/\r\n/g, '\n')
    .replace(HIDDEN_IN_TEXT, (character: string, kept?: string) => kept ?? codeOf(character));

export const visibleChoice = (label: string): string =>
  tabsIn(visibleText(label)).replace(UNCLEAR_GAP, gapOf);

export const visibleCommand = (command: string): string =>
  tabsIn(command)
    .replace(HIDDEN, codeOf)
    .replace(EMPTY_LINES, (gap) => `\n⟨prázdne riadky: ${String(linesIn(gap))}⟩\n`)
    .replace(LONG_GAP, gapOf);

export const fitsInline = (command: string): boolean =>
  command.length <= INLINE_LENGTH && !command.includes('\n');
