import type { Token } from 'marked';
import { memo, useMemo } from 'react';
import { lexMarkdown } from './lex-markdown';
import { MarkdownBlocks } from './MarkdownBlocks';

export function MarkdownBody({ tokens }: { readonly tokens: readonly Token[] }) {
  return (
    <div className="cm-body aw-md">
      <MarkdownBlocks tokens={tokens} />
    </div>
  );
}

function MarkdownText({ text }: { readonly text: string }) {
  const tokens = useMemo(() => lexMarkdown(text), [text]);
  return <MarkdownBody tokens={tokens} />;
}

export const Markdown = memo(MarkdownText);
