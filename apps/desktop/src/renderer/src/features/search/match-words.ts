import { foldText } from '@relay/client';
import { highlightRanges } from '../list/Highlight';

const termsOf = (query: string): readonly string[] => [
  ...new Set(foldText(query).split(/\s+/).filter(Boolean)),
];

export const matchesWords = (parts: readonly (string | null)[], query: string): boolean => {
  const terms = termsOf(query);
  const text = foldText(parts.filter((part) => part !== null).join('\n'));
  return terms.length > 0 && terms.every((term) => text.includes(term));
};

export const matchMarks = (text: string, query: string): boolean[] => {
  const byTerm = termsOf(query).map((term) => highlightRanges(text, term));
  return Array.from(text).map((_, index) => byTerm.some((marks) => marks[index] === true));
};
