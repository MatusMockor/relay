import { useMemo } from 'react';
import { excerptOf } from '../markdown/excerpt-blocks';
import { lexMarkdown } from '../markdown/lex-markdown';
import { MarkdownBody } from '../markdown/Markdown';

export interface AssignmentProps {
  readonly text: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

export function Assignment({ text, expanded, onToggle }: AssignmentProps) {
  const blocks = useMemo(() => lexMarkdown(text), [text]);
  const excerpt = useMemo(() => excerptOf(blocks), [blocks]);
  return (
    <>
      <MarkdownBody tokens={expanded ? blocks : excerpt.blocks} />
      {excerpt.shortened ? (
        <button type="button" className="link" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? 'Zobraziť menej' : 'Zobraziť celé zadanie'}
        </button>
      ) : null}
    </>
  );
}
