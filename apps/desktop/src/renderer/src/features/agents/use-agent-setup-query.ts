import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AGENT_SETUP_QUERY } from './agent-overview-cache';
import type { AgentOverviewClient } from './agent-overview-client';

export const useAgentSetupQuery = (client: AgentOverviewClient | null) =>
  useQuery({
    queryKey: AGENT_SETUP_QUERY,
    queryFn: client === null ? skipToken : () => client.setup(),
    staleTime: 0,
    networkMode: 'always',
  });

export const useAgentSetupSync = (client: AgentOverviewClient | null): void => {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      client?.follow(() => {
        void queryClient.invalidateQueries({ queryKey: AGENT_SETUP_QUERY });
      }),
    [client, queryClient],
  );
};
