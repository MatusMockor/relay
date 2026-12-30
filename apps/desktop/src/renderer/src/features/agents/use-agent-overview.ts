import type { AgentOverview } from '@relay/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useAgentOverviewEnabled } from '../../data/hooks/use-source-visibility';
import { AGENT_OVERVIEW_QUERY, applyOverviewEvent } from './agent-overview-cache';
import { type AgentOverviewClient, createAgentOverviewClient } from './agent-overview-client';
import { usePageVisible } from './use-page-visible';

export const useAgentOverviewClient = (): AgentOverviewClient | null => {
  const { platform } = useAppContext();
  const { bridge } = platform;
  return useMemo(() => (bridge === null ? null : createAgentOverviewClient(bridge)), [bridge]);
};

export const useVisibleAgentClient = (): AgentOverviewClient | null => {
  const client = useAgentOverviewClient();
  return useAgentOverviewEnabled() ? client : null;
};

export const useAgentOverviewQuery = (client: AgentOverviewClient | null) =>
  useQuery({
    queryKey: AGENT_OVERVIEW_QUERY,
    queryFn: client === null ? skipToken : () => client.snapshot(),
    staleTime: 0,
    networkMode: 'always',
  });

export const useAgentOverview = (client: AgentOverviewClient) => {
  const queryClient = useQueryClient();
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    return client.watch((event) => {
      queryClient.setQueryData<AgentOverview>(AGENT_OVERVIEW_QUERY, (current) =>
        applyOverviewEvent(current, event),
      );
    });
  }, [client, queryClient, visible]);
  return useAgentOverviewQuery(client);
};

export const useRefreshAgents = (client: AgentOverviewClient) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.refresh(),
    networkMode: 'always',
    onSuccess: (overview) => {
      queryClient.setQueryData(AGENT_OVERVIEW_QUERY, overview);
    },
  });
};
