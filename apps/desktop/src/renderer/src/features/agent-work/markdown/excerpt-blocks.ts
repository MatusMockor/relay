import type { MarkedToken } from 'marked';
import { lexMarkdown } from './lex-markdown';

const EXCERPT_LENGTH = 260;
const LONG_BLOCK = 480;

export interface MarkdownExcerpt {
  readonly blocks: readonly MarkedToken[];
  readonly shortened: boolean;
}

const startOf = (raw: string): readonly MarkedToken[] =>
  lexMarkdown(`${raw.slice(0, EXCERPT_LENGTH).replace(/\s+\S*$/, '')}…`);

const fitting = (blocks: readonly MarkedToken[]): number => {
  let length = 0;
  return blocks.findIndex(({ raw }) => {
    length += raw.length;
    return length > EXCERPT_LENGTH;
  });
};

export const excerptOf = (blocks: readonly MarkedToken[]): MarkdownExcerpt => {
  const first = blocks[0];
  if (first?.type === 'paragraph' && first.raw.length > LONG_BLOCK) {
    return { blocks: startOf(first.raw), shortened: true };
  }
  const end = fitting(blocks);
  const shown = end < 0 ? blocks : blocks.slice(0, Math.max(1, end));
  return { blocks: shown, shortened: shown.length < blocks.length };
};
