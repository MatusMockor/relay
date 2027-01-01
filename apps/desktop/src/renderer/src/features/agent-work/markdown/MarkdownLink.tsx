import type { Tokens } from 'marked';
import type { ReactNode } from 'react';
import { ChatLink } from '../../messenger/content/ChatLink';
import { isWorkPath } from '../links/work-path';
import { WorkLink } from '../links/WorkLink';
import { useExactMarkdown } from './exact-markdown';

const isShown = ({ text, href }: Tokens.Link): boolean =>
  text === href || `mailto:${text}` === href || `http://${text}` === href;

const addressOf = (link: Tokens.Link, exact: boolean): string =>
  exact && !isShown(link) ? ` (${link.href})` : '';

const titleOf = (title: string | null | undefined): string => (title ? ` (${title})` : '');

export interface MarkdownLinkProps {
  readonly link: Tokens.Link;
  readonly children: ReactNode;
}

export function MarkdownLink({ link, children }: MarkdownLinkProps) {
  const exact = useExactMarkdown();
  const { href, text, title } = link;
  const shown = text.trim() === '' ? href : children;
  return (
    <>
      {isWorkPath(href) ? (
        <WorkLink path={href}>{shown}</WorkLink>
      ) : (
        <ChatLink url={href}>{shown}</ChatLink>
      )}
      {titleOf(title)}
      {text.trim() === '' ? '' : addressOf(link, exact)}
    </>
  );
}
