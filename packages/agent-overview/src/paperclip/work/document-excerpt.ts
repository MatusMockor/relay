import { type MarkedToken, marked, type Token, type Tokens } from 'marked';

const READ_LENGTH = 8_000;
const EXCERPT_LENGTH = 400;
const LONGEST_PARAGRAPH = 800;
const MAX_BLOCKS = 4;
const INVISIBLE = new Set(['space', 'def']);

const plain = (text: string): string =>
  text
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const startOfBody = (body: string): string => {
  const text = body.replace(/\r\n?/g, '\n');
  if (text.length <= READ_LENGTH) {
    return text;
  }
  const start = text.slice(0, READ_LENGTH);
  return start.slice(0, Math.max(start.lastIndexOf('\n'), 0)) || start;
};

const startOfWords = (raw: string, room: number): string =>
  raw.slice(0, Math.max(room, 0)).replace(/\s*\S*$/, '');

const startOfParagraph = ({ tokens }: Tokens.Paragraph): string => {
  let text = '';
  for (const token of tokens) {
    if (text.length + token.raw.length > EXCERPT_LENGTH) {
      const more =
        token.type === 'text' ? startOfWords(token.raw, EXCERPT_LENGTH - text.length) : '';
      return `${text}${more}`.trimEnd();
    }
    text += token.raw;
  }
  return text;
};

const startOfList = ({ items }: Tokens.List, room: number): string => {
  let text = '';
  for (const { raw } of items.slice(0, MAX_BLOCKS)) {
    if (text.length + raw.length > room) {
      return text;
    }
    text += raw;
  }
  return text;
};

const startOfBlock = (block: MarkedToken, room: number, isFirst: boolean): string => {
  if (block.type === 'list') {
    return startOfList(block, room);
  }
  if (block.type !== 'paragraph' || !isFirst) {
    return '';
  }
  if (block.raw.length <= LONGEST_PARAGRAPH) {
    return block.raw;
  }
  const start = startOfParagraph(block);
  return start === '' ? '' : `${start}…`;
};

const isTitle = (block: Token | undefined, title: string): boolean =>
  block?.type === 'heading' && plain((block as Tokens.Heading).text) === plain(title);

const withoutLastHeading = (parts: readonly Token[]): readonly Token[] =>
  parts.length > 1 && parts.at(-1)?.type === 'heading' ? parts.slice(0, -1) : parts;

const visibleBlocks = (body: string): readonly Token[] => {
  try {
    return marked.lexer(startOfBody(body)).filter(({ type }) => !INVISIBLE.has(type));
  } catch {
    return [];
  }
};

export const documentExcerpt = (body: string, title: string): string => {
  const blocks = visibleBlocks(body);
  const shown = (isTitle(blocks[0], title) ? blocks.slice(1) : blocks).slice(0, MAX_BLOCKS);
  const parts: Token[] = [];
  let room = EXCERPT_LENGTH;
  for (const block of shown) {
    if (block.raw.length > room) {
      const isFirst = parts.every(({ type }) => type === 'heading');
      const raw = startOfBlock(block as MarkedToken, room, isFirst);
      parts.push(...(raw === '' ? [] : [{ ...block, raw }]));
      break;
    }
    parts.push(block);
    room -= block.raw.length;
  }
  return withoutLastHeading(parts)
    .map(({ raw }) => raw.replace(/^\n+|\s+$/g, ''))
    .join('\n\n');
};
