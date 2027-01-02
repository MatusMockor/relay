import type { AgentSourceKind } from '@relay/shared';
import type { AgentOverviewClient } from './agent-overview-client';
import { useAgentSetupQuery } from './use-agent-setup-query';

const SOON_MS = 3 * 24 * 60 * 60_000;

export const useSignInEndsSoon = (
  client: AgentOverviewClient,
  source: AgentSourceKind,
  now: Date,
): boolean => {
  const { data } = useAgentSetupQuery(client);
  const expiresAt = source === 't3' ? (data?.signIn.t3.expiresAt ?? null) : null;
  return expiresAt !== null && Date.parse(expiresAt) - now.getTime() <= SOON_MS;
};
