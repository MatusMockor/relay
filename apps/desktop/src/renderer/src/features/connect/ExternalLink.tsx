import type { ReactNode } from 'react';
import { useAppContext } from '../../data/hooks/services-context';

export interface ExternalLinkProps {
  readonly url: string;
  readonly children: ReactNode;
}

export function ExternalLink({ url, children }: ExternalLinkProps) {
  const { platform } = useAppContext();
  return (
    <button
      type="button"
      className="ts-link"
      onClick={() => {
        platform.openExternal(url);
      }}
    >
      {children}
    </button>
  );
}
