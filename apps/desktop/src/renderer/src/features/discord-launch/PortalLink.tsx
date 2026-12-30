import { PORTAL_URL } from '@relay/discord-bridge/notices';
import type { ReactNode } from 'react';
import { useAppContext } from '../../data/hooks/services-context';

export interface PortalLinkProps {
  readonly applicationId?: string;
  readonly children: ReactNode;
}

export function PortalLink({ applicationId, children }: PortalLinkProps) {
  const { platform } = useAppContext();
  return (
    <button
      type="button"
      className="ts-link"
      onClick={() => {
        platform.openExternal(
          applicationId === undefined ? PORTAL_URL : `${PORTAL_URL}/${applicationId}`,
        );
      }}
    >
      {children}
    </button>
  );
}
