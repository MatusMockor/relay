const PROPERTY = 'user-modify';
const HARMLESS = 'relay-none';

const hexOf = (char: string): string => char.charCodeAt(0).toString(16);

const plainOrEscaped = (char: string): string => {
  const codes = `${hexOf(char)}|${hexOf(char.toUpperCase())}`;
  return `(?:\\\\?${char}|\\\\0{0,4}(?:${codes})(?:\\r\\n|\\s)?)`;
};

const EDITABLE = new RegExp(Array.from(PROPERTY, plainOrEscaped).join(''), 'gi');

export const withoutEditableText = (css: string): string => css.replace(EDITABLE, HARMLESS);
