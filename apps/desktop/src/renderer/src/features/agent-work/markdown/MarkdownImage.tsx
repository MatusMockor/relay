import type { Tokens } from 'marked';
import { BlockImage } from '../../messenger/content/BlockImage';
import { useExactMarkdown } from './exact-markdown';

export function MarkdownImage({ image }: { readonly image: Tokens.Image }) {
  const exact = useExactMarkdown();
  const { href, text, title } = image;
  return (
    <>
      <BlockImage block={{ type: 'image', url: href, alt: text }} />
      {title ? ` (${title})` : ''}
      {exact ? ` (${href})` : ''}
    </>
  );
}
