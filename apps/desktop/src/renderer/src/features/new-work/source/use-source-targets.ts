import type { AgentWorkSourceKind, AgentWorkTargets } from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';

export const LIVE = { staleTime: 0, retry: false, networkMode: 'always' } as const;

export interface SourceTargets {
  readonly data: AgentWorkTargets | undefined;
  readonly error: unknown;
  readonly isFetching: boolean;
  readonly reread: () => void;
}

export const useSourceTargets = (
  source: AgentWorkSourceKind,
  client: AgentWorkClient | null,
  connected: boolean,
): SourceTargets => {
  const listed = client !== null && connected;
  const { data, error, isFetching, refetch } = useQuery({
    ...LIVE,
    queryKey: ['agentWork', 'targets', source],
    queryFn: listed ? () => client.targets(source) : skipToken,
  });
  return {
    data: listed ? data : undefined,
    error,
    isFetching,
    reread: () => {
      if (listed) {
        void refetch();
      }
    },
  };
};
