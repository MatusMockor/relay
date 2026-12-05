export interface TextPart {
  readonly text: string;
  readonly link: boolean;
}

const CANDIDATE = /(?<![\p{L}\p{N}_])https?:\/\/[^\s<>"„“”«»]+/giu;
const PUNCTUATION: ReadonlySet<string> = new Set(".,;:!?…'’‘‚*");
const BRACKETS: readonly (readonly [open: string, close: string])[] = [
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
];

const countOf = (text: string, char: string): number => text.split(char).length - 1;

const withoutTrailingPunctuation = (candidate: string): string => {
  const unmatched = new Map(
    BRACKETS.map(([open, close]) => [close, countOf(candidate, close) - countOf(candidate, open)]),
  );
  let end = candidate.length;
  while (end > 0) {
    const char = candidate.charAt(end - 1);
    const extra = unmatched.get(char) ?? 0;
    if (!PUNCTUATION.has(char) && extra <= 0) {
      return candidate.slice(0, end);
    }
    unmatched.set(char, extra - 1);
    end -= 1;
  }
  return '';
};

const isWebUrl = (text: string): boolean => {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol);
  } catch {
    return false;
  }
};

export const textParts = (text: string): readonly TextPart[] => {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(CANDIDATE)) {
    const url = withoutTrailingPunctuation(match[0]);
    if (!isWebUrl(url)) {
      continue;
    }
    parts.push({ text: text.slice(end, match.index), link: false }, { text: url, link: true });
    end = match.index + url.length;
  }
  return [...parts, { text: text.slice(end), link: false }].filter((part) => part.text !== '');
};
