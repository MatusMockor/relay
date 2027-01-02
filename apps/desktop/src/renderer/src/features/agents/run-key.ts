import { type AgentOverview, type AgentRun, agentRunKeyOf } from '@relay/shared';

export const runKeyOf = agentRunKeyOf;

export const findRun = (overview: AgentOverview, key: string | null): AgentRun | null =>
  overview.flatMap(({ runs }) => runs).find((run) => runKeyOf(run) === key) ?? null;
