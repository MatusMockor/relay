import type { ChatBlock } from '@relay/shared';
import { BlockImage } from './BlockImage';
import { ChatInlines } from './ChatInlines';

type ListBlock = Extract<ChatBlock, { type: 'list' }>;

const INDENT_PX = 22;

function BlockList({ block }: { readonly block: ListBlock }) {
  const Tag = block.ordered ? 'ol' : 'ul';
  return (
    <Tag style={{ marginLeft: block.indent * INDENT_PX }}>
      {block.items.map((item, index) => (
        <li key={index}>
          <ChatInlines content={item} />
        </li>
      ))}
    </Tag>
  );
}

function Block({ block }: { readonly block: ChatBlock }) {
  switch (block.type) {
    case 'paragraph':
      return (
        <p>
          <ChatInlines content={block.content} />
        </p>
      );
    case 'quote':
      return (
        <blockquote>
          <ChatInlines content={block.content} />
        </blockquote>
      );
    case 'code':
      return (
        <pre tabIndex={0} aria-label="Blok kódu">
          <code>{block.text}</code>
        </pre>
      );
    case 'list':
      return <BlockList block={block} />;
    case 'image':
      return <BlockImage block={block} />;
    case 'divider':
      return <hr />;
  }
}

export function ChatBlocks({
  blocks,
  text,
}: {
  readonly blocks: readonly ChatBlock[];
  readonly text: string;
}) {
  if (blocks.length === 0 && text === '') {
    return null;
  }
  return (
    <div className="cm-body">
      {blocks.length === 0 ? (
        <p>{text}</p>
      ) : (
        blocks.map((block, index) => <Block key={index} block={block} />)
      )}
    </div>
  );
}
