import { foldText } from '@relay/client';
import { highlightRanges } from '../../list/Highlight';

const LEAD = 28;
const LETTER = /[\p{L}\p{N}]/u;

const termsOf = (query: string): readonly string[] => [
  ...new Set(
    foldText(query)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean),
  ),
];

const startsWord = (chars: readonly string[], index: number): boolean =>
  index === 0 || !LETTER.test(chars[index - 1] ?? '');

const termMarks = (text: string, chars: readonly string[], term: string): boolean[] => {
  const marks = highlightRanges(text, term);
  let run = false;
  return marks.map((mark, index) => {
    run = mark && (startsWord(chars, index) || (run && marks[index - 1] === true));
    return run;
  });
};

export const wordMarks = (text: string, query: string): boolean[] => {
  const chars = Array.from(text);
  const byTerm = termsOf(query).map((term) => termMarks(text, chars, term));
  return chars.map((_, index) => byTerm.some((marks) => marks[index] === true));
};

export const excerptOf = (text: string, query: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  const chars = Array.from(line);
  const at = wordMarks(line, query).indexOf(true);
  if (at <= LEAD) {
    return line;
  }
  const from = at - LEAD;
  const space = chars.indexOf(' ', from);
  const start = space === -1 || space >= at ? from : space + 1;
  return `… ${chars.slice(start).join('')}`;
};
