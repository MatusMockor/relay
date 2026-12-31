import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useAgentOverviewEnabled } from '../../data/hooks/use-source-visibility';
import { AGENT_OVERVIEW_QUERY } from './agent-overview-cache';
import { type AgentOverviewClient, createAgentOverviewClient } from './agent-overview-client';
import { useAgentStream } from './use-agent-stream';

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

export const useAgentOverview = (client: AgentOverviewClient | null) => {
  useAgentStream(client);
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
