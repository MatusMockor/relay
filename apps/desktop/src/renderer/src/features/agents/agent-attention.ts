import type { AgentOverview, AgentRunState, AgentSourceKind } from '@relay/shared';

export type AgentAttention = Exclude<AgentRunState, 'done'>;

const MOST_URGENT_FIRST: readonly AgentAttention[] = ['needsMe', 'failed', 'working'];

export const agentAttention = (
  overview: AgentOverview,
  source: AgentSourceKind | null,
): AgentAttention | null => {
  const states = overview
    .filter((snapshot) => source === null || snapshot.source === source)
    .flatMap(({ runs }) => runs.map(({ state }) => state));
  return MOST_URGENT_FIRST.find((state) => states.includes(state)) ?? null;
};
