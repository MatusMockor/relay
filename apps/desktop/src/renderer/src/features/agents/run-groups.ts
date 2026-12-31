import type { AgentOverview, AgentRun, AgentRunState, AgentSourceKind } from '@relay/shared';
import { RUN_STATE } from './source-meta';
import { snapshotsOf } from './use-visible-overview';

export interface AgentRunGroup {
  readonly state: AgentRunState;
  readonly label: string;
  readonly runs: readonly AgentRun[];
}

export interface AgentRunList {
  readonly overview: AgentOverview;
  readonly groups: readonly AgentRunGroup[];
  readonly runs: readonly AgentRun[];
}

const ORDER: readonly AgentRunState[] = ['needsMe', 'failed', 'working', 'done'];

const newestFirst = (left: AgentRun, right: AgentRun): number =>
  Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.id.localeCompare(right.id);

const groupRuns = (overview: AgentOverview): AgentRunGroup[] => {
  const runs = overview.flatMap((snapshot) => snapshot.runs).sort(newestFirst);
  return ORDER.map((state) => ({
    state,
    label: RUN_STATE[state].label,
    runs: runs.filter((run) => run.state === state),
  })).filter((group) => group.runs.length > 0);
};

const listOf = (overview: AgentOverview): AgentRunList => {
  const groups = groupRuns(overview);
  return { overview, groups, runs: groups.flatMap((group) => group.runs) };
};

const listsByOverview = new WeakMap<AgentOverview, Map<string, AgentRunList>>();

export const runListOf = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
): AgentRunList => {
  const lists = listsByOverview.get(overview) ?? new Map<string, AgentRunList>();
  listsByOverview.set(overview, lists);
  const key = sources.join();
  const list = lists.get(key) ?? listOf(snapshotsOf(overview, sources));
  lists.set(key, list);
  return list;
};
