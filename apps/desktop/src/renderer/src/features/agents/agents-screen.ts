import type { AgentOverview, AgentRun } from '@relay/shared';
import { type AgentRunGroup, groupRuns } from './run-groups';
import { findRun } from './run-key';

export interface AgentsScreen {
  readonly groups: readonly AgentRunGroup[];
  readonly runs: readonly AgentRun[];
  readonly selected: AgentRun | null;
}

export const agentsScreen = (overview: AgentOverview, selectedKey: string | null): AgentsScreen => {
  const groups = groupRuns(overview);
  const runs = groups.flatMap((group) => group.runs);
  return { groups, runs, selected: findRun(overview, selectedKey) ?? runs[0] ?? null };
};
