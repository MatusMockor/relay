import type { Token } from 'marked';
import { decodeEntities } from './html-entities';
import { lexMarkdown } from './lex-markdown';

const READ_LENGTH = 1_200;
const SHOWN_LENGTH = 320;
const SPACED: ReadonlySet<string> = new Set(['br', 'hr', 'space']);

const childrenOf = (token: Token): readonly Token[] => {
  if (token.type === 'list') {
    return (token as { readonly items: readonly Token[] }).items;
  }
  return 'tokens' in token && token.tokens !== undefined ? token.tokens : [];
};

const textOf = (token: Token): string => {
  if (SPACED.has(token.type)) {
    return ' ';
  }
  if (token.type === 'table') {
    const { header, rows } = token as unknown as {
      readonly header: readonly { readonly text: string }[];
      readonly rows: readonly (readonly { readonly text: string }[])[];
    };
    return [header, ...rows].map((row) => row.map(({ text }) => text).join(', ')).join('; ');
  }
  const children = childrenOf(token);
  if (children.length > 0) {
    return children.map(textOf).join(token.type === 'list' ? ' ' : '');
  }
  if (token.type === 'text') {
    return decodeEntities(token.raw);
  }
  return 'text' in token && typeof token.text === 'string' ? token.text : token.raw;
};

export const plainStartOf = (markdown: string): string => {
  const text = lexMarkdown(markdown.trim().slice(0, READ_LENGTH))
    .map(textOf)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > SHOWN_LENGTH || markdown.trim().length > READ_LENGTH
    ? `${text.slice(0, SHOWN_LENGTH).trimEnd()}…`
    : text;
};
