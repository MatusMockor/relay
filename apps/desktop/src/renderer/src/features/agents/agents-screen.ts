import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { type AgentRunList, runListOf } from './run-groups';
import { findRun } from './run-key';

export interface AgentsScreen extends AgentRunList {
  readonly selected: AgentRun | null;
}

export interface RunChoice {
  readonly selectedKey: string | null;
  readonly shownKey: string | null;
}

export const agentsScreen = (
  data: AgentOverview,
  sources: readonly AgentSourceKind[],
  { selectedKey, shownKey }: RunChoice,
): AgentsScreen => {
  const list = runListOf(data, sources);
  const kept = findRun(list.overview, selectedKey) ?? findRun(list.overview, shownKey);
  return { ...list, selected: kept ?? list.runs[0] ?? null };
};
