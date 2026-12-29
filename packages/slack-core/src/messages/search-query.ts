import type { ChatSearchPlace } from '@relay/engine';

const QUOTES = /["“”„]/gu;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const SYNTAX = /^-|[:*<>]/u;

export interface SlackSearchQuery {
  readonly text: string;
  readonly narrowed: boolean;
}

const literal = (term: string): string => (SYNTAX.test(term) ? `"${term}"` : term);

const termsOf = (query: string): readonly string[] =>
  query
    .replace(QUOTES, ' ')
    .split(/\s+/u)
    .filter((term) => WORD_CHARACTER.test(term))
    .map(literal);

const modifierOf = ({ kind, name, memberId }: ChatSearchPlace): string | null => {
  if (kind === 'direct') {
    return memberId === null ? null : `in:<@${memberId}>`;
  }
  return kind === 'group' ? null : `in:${name}`;
};

export const searchQueryOf = (
  query: string,
  within: ChatSearchPlace | null,
): SlackSearchQuery | null => {
  const terms = termsOf(query);
  if (terms.length === 0) {
    return null;
  }
  const modifier = within === null ? null : modifierOf(within);
  return {
    text: [...terms, ...(modifier === null ? [] : [modifier])].join(' '),
    narrowed: within === null || modifier !== null,
  };
};
