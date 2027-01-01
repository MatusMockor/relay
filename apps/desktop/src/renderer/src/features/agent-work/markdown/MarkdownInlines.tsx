import type { MarkedToken, Token } from 'marked';
import { BlockImage } from '../../messenger/content/BlockImage';
import { decodeEntities } from './html-entities';
import { MarkdownLink } from './MarkdownLink';

const MAX_DEPTH = 12;
const LINE_BREAK = /^<br\s*\/?>$/i;

export interface MarkdownInlinesProps {
  readonly tokens: readonly Token[];
  readonly depth: number;
}

function Inline({ token, depth }: { readonly token: MarkedToken; readonly depth: number }) {
  if (depth > MAX_DEPTH) {
    return token.raw;
  }
  switch (token.type) {
    case 'strong':
      return (
        <strong className="b">
          <MarkdownInlines tokens={token.tokens} depth={depth + 1} />
        </strong>
      );
    case 'em':
      return (
        <em className="i">
          <MarkdownInlines tokens={token.tokens} depth={depth + 1} />
        </em>
      );
    case 'del':
      return (
        <del className="s">
          <MarkdownInlines tokens={token.tokens} depth={depth + 1} />
        </del>
      );
    case 'codespan':
      return <code>{token.text}</code>;
    case 'br':
      return <br />;
    case 'escape':
      return token.text;
    case 'link':
      return (
        <MarkdownLink href={token.href}>
          <MarkdownInlines tokens={token.tokens} depth={depth + 1} />
        </MarkdownLink>
      );
    case 'image':
      return <BlockImage block={{ type: 'image', url: token.href, alt: token.text }} />;
    case 'checkbox':
      return (
        <input
          type="checkbox"
          checked={token.checked}
          disabled
          aria-label={token.checked ? 'Hotovo' : 'Nehotové'}
        />
      );
    case 'html':
      return LINE_BREAK.test(token.text.trim()) ? <br /> : token.text;
    case 'text':
      return token.tokens === undefined ? (
        decodeEntities(token.text)
      ) : (
        <MarkdownInlines tokens={token.tokens} depth={depth + 1} />
      );
    default:
      return token.raw;
  }
}

export function MarkdownInlines({ tokens, depth }: MarkdownInlinesProps) {
  return tokens.map((token, index) => (
    <Inline key={index} token={token as MarkedToken} depth={depth} />
  ));
}
