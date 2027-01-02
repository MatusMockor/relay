import { agentWorkKeyOf } from '@relay/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { openAgentWork } from '../../mail/navigation';
import { useOpenedWork } from '../work-context';
import { documentKeyOf } from './work-path';

export interface WorkLinkProps {
  readonly path: string;
  readonly children: ReactNode;
}

export function WorkLink({ path, children }: WorkLinkProps) {
  const { work, client } = useOpenedWork();
  const { data } = useQuery({
    queryKey: ['agent-work', 'link', agentWorkKeyOf(work), path],
    queryFn: () => client.resolveLink(work, path),
    enabled: work.source === 'paperclip',
    networkMode: 'always',
    retry: false,
  });
  if (data === undefined || data === null) {
    return <span>{children}</span>;
  }
  return (
    <button
      type="button"
      className="cm-link aw-link"
      title={path}
      onClick={() => {
        openAgentWork(data, documentKeyOf(path));
      }}
    >
      {children}
    </button>
  );
}
