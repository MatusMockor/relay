import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import type { AgentRunList } from '../../agents/run-groups';

export interface KnownWork {
  readonly overview: AgentOverview;
  readonly sources: readonly AgentSourceKind[];
  readonly waiting: readonly AgentRun[];
}

const knownByList = new WeakMap<AgentRunList, KnownWork>();

export const knownWorkOf = (list: AgentRunList, sources: readonly AgentSourceKind[]): KnownWork => {
  const known = knownByList.get(list) ?? {
    overview: list.overview,
    sources,
    waiting: list.groups.find(({ state }) => state === 'needsMe')?.runs ?? [],
  };
  knownByList.set(list, known);
  return known;
};
