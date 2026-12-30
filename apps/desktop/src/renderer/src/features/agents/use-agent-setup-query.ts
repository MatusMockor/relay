import { skipToken, useQuery } from '@tanstack/react-query';
import { AGENT_SETUP_QUERY } from './agent-overview-cache';
import type { AgentOverviewClient } from './agent-overview-client';

export const useAgentSetupQuery = (client: AgentOverviewClient | null) =>
  useQuery({
    queryKey: AGENT_SETUP_QUERY,
    queryFn: client === null ? skipToken : () => client.setup(),
    staleTime: 0,
    networkMode: 'always',
  });
