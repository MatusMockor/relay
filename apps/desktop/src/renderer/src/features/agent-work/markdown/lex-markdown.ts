import type { MarkedToken } from 'marked';
import { BoundedLexer } from './BoundedLexer';

export const MAX_MARKDOWN_LENGTH = 400_000;

const plain = (text: string): readonly MarkedToken[] => [{ type: 'code', raw: text, text }];

export const lexMarkdown = (text: string): readonly MarkedToken[] => {
  if (text.length > MAX_MARKDOWN_LENGTH) {
    return plain(text);
  }
  try {
    const tokens = new BoundedLexer({ gfm: true }).lex(text) as MarkedToken[];
    return tokens.filter(({ type }) => type !== 'space' && type !== 'def');
  } catch {
    return plain(text);
  }
};
