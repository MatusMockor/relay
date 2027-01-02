import { queryOptions, skipToken, useQuery } from '@tanstack/react-query';
import { AGENT_SETUP_QUERY } from './agent-overview-cache';
import type { AgentOverviewClient } from './agent-overview-client';

const setupOptions = (client: AgentOverviewClient | null) =>
  queryOptions({
    queryKey: AGENT_SETUP_QUERY,
    queryFn: client === null ? skipToken : () => client.setup(),
    staleTime: 0,
    networkMode: 'always',
  });

export const useAgentSetupQuery = (client: AgentOverviewClient | null) =>
  useQuery(setupOptions(client));

export const useLoadedAgentSetup = (client: AgentOverviewClient | null) =>
  useQuery({ ...setupOptions(client), enabled: false });
