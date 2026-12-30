import type { AgentOverview } from '@relay/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AGENT_OVERVIEW_QUERY, applyOverviewEvent } from '../agents/agent-overview-cache';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { usePageVisible } from '../agents/use-page-visible';

export const useAgentSnapshots = () => {
  const client = useVisibleAgentClient();
  const queryClient = useQueryClient();
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible || client === null) {
      return undefined;
    }
    return client.watch((event) => {
      queryClient.setQueryData<AgentOverview>(AGENT_OVERVIEW_QUERY, (current) =>
        applyOverviewEvent(current, event),
      );
    });
  }, [client, queryClient, visible]);
  return useQuery({
    queryKey: AGENT_OVERVIEW_QUERY,
    queryFn: client === null ? skipToken : () => client.snapshot(),
    staleTime: 0,
    networkMode: 'always',
  });
};
