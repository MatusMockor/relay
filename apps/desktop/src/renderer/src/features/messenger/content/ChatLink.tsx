import { isExternalUrl } from '@relay/client/mail-html';
import type { ReactNode } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';

export function ChatLink({
  url,
  children,
}: {
  readonly url: string;
  readonly children: ReactNode;
}) {
  const { platform } = useAppContext();
  if (!isExternalUrl(url)) {
    return <span>{children}</span>;
  }
  return (
    <a
      className="cm-link"
      href={url}
      title={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        event.preventDefault();
        platform.openExternal(url);
      }}
    >
      {children}
    </a>
  );
}
