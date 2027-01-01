const HIDDEN = /(?![\n\t])[\p{Cc}\p{Cf}\u2028\u2029\u3164\uffa0]/gu;
const BLANK = /(?! )[\p{Zs}\p{Default_Ignorable_Code_Point}\p{Co}\p{Cn}\p{Cs}\u2800]/gu;
const LONG_GAP = /[ \t]{8,}/g;
const EMPTY_LINES = /\n(?:[ \t]*\n){2,}/g;
const INLINE_LENGTH = 90;

const codeOf = (character: string): string =>
  `⟨U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`;

const linesIn = (gap: string): number => gap.split('\n').length - 2;

export const visibleText = (text: string): string => text.replace(HIDDEN, codeOf);

export const visibleCommand = (command: string): string =>
  visibleText(command)
    .replace(BLANK, codeOf)
    .replace(EMPTY_LINES, (gap) => `\n⟨prázdne riadky: ${String(linesIn(gap))}⟩\n`)
    .replace(LONG_GAP, (gap) => `⟨medzery: ${String(gap.length)}⟩`);

export const fitsInline = (command: string): boolean =>
  command.length <= INLINE_LENGTH && !command.includes('\n');
