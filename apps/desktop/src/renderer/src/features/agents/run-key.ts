import type { AgentOverview, AgentRun } from '@relay/shared';

export const runKeyOf = ({ source, id }: Pick<AgentRun, 'source' | 'id'>): string =>
  `${source}:${id}`;

export const findRun = (overview: AgentOverview, key: string | null): AgentRun | null =>
  overview.flatMap(({ runs }) => runs).find((run) => runKeyOf(run) === key) ?? null;
