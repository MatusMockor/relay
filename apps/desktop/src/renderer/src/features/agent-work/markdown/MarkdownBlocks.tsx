import type { MarkedToken, Token, Tokens } from 'marked';
import { MarkdownInlines } from './MarkdownInlines';
import { MarkdownTable } from './MarkdownTable';
import { dropsCells } from './table-cells';

const MAX_DEPTH = 12;
const HEADINGS = ['h3', 'h4', 'h5', 'h6'] as const;

export interface MarkdownBlocksProps {
  readonly tokens: readonly Token[];
  readonly depth?: number;
}

function Heading({ token }: { readonly token: Tokens.Heading }) {
  const Tag = HEADINGS[Math.min(token.depth, HEADINGS.length) - 1] ?? 'h6';
  return (
    <Tag>
      <MarkdownInlines tokens={token.tokens} depth={0} />
    </Tag>
  );
}

function List({ token, depth }: { readonly token: Tokens.List; readonly depth: number }) {
  const items = token.items.map((item, index) => (
    <li key={index} className={item.task ? 'aw-todo' : undefined}>
      <MarkdownBlocks tokens={item.tokens} depth={depth + 1} />
    </li>
  ));
  return token.ordered ? (
    <ol start={token.start === '' ? undefined : token.start}>{items}</ol>
  ) : (
    <ul>{items}</ul>
  );
}

function Block({ token, depth }: { readonly token: MarkedToken; readonly depth: number }) {
  if (depth > MAX_DEPTH) {
    return token.raw;
  }
  switch (token.type) {
    case 'heading':
      return <Heading token={token} />;
    case 'paragraph':
      return (
        <p>
          <MarkdownInlines tokens={token.tokens} depth={0} />
        </p>
      );
    case 'blockquote':
      return (
        <blockquote>
          <MarkdownBlocks tokens={token.tokens} depth={depth + 1} />
        </blockquote>
      );
    case 'code':
      return (
        <>
          {token.lang ? <p className="cm-note">{token.lang}</p> : null}
          <pre tabIndex={0} aria-label="Blok kódu">
            <code>{token.text}</code>
          </pre>
        </>
      );
    case 'list':
      return <List token={token} depth={depth} />;
    case 'table':
      return dropsCells(token) ? (
        <pre tabIndex={0} aria-label="Tabuľka">
          <code>{token.raw}</code>
        </pre>
      ) : (
        <MarkdownTable table={token} />
      );
    case 'hr':
      return <hr />;
    case 'html':
      return <p>{token.text}</p>;
    case 'def':
      return <p>{token.raw.trim()}</p>;
    case 'space':
      return null;
    default:
      return <MarkdownInlines tokens={[token]} depth={depth} />;
  }
}

export function MarkdownBlocks({ tokens, depth = 0 }: MarkdownBlocksProps) {
  return tokens.map((token, index) => (
    <Block key={index} token={token as MarkedToken} depth={depth} />
  ));
}
