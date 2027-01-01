const HIDDEN = /(?![\n\t])[\p{Cc}\p{Cf}\u2028\u2029\u3164\uffa0]/gu;
const INLINE_LENGTH = 90;

export const visibleCommand = (command: string): string =>
  command.replace(
    HIDDEN,
    (character) =>
      `⟨U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`,
  );

export const fitsInline = (command: string): boolean =>
  command.length <= INLINE_LENGTH && !command.includes('\n');
