import { ExactMarkdown } from '../markdown/exact-markdown';
import { Markdown } from '../markdown/Markdown';
import { visibleText } from './visible-command';

export function RequestText({ text }: { readonly text: string }) {
  return (
    <ExactMarkdown value>
      <Markdown text={visibleText(text)} />
    </ExactMarkdown>
  );
}
