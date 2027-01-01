import type { ReactNode } from 'react';
import { ChatLink } from '../../messenger/content/ChatLink';
import { isWorkPath } from '../links/work-path';
import { WorkLink } from '../links/WorkLink';

export interface MarkdownLinkProps {
  readonly href: string;
  readonly children: ReactNode;
}

export function MarkdownLink({ href, children }: MarkdownLinkProps) {
  return isWorkPath(href) ? (
    <WorkLink path={href}>{children}</WorkLink>
  ) : (
    <ChatLink url={href}>{children}</ChatLink>
  );
}
