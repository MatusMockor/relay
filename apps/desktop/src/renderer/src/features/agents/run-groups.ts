import type { AgentOverview, AgentRun, AgentRunState } from '@relay/shared';

export interface AgentRunGroup {
  readonly state: AgentRunState;
  readonly label: string;
  readonly runs: readonly AgentRun[];
}

const GROUPS: readonly { readonly state: AgentRunState; readonly label: string }[] = [
  { state: 'needsMe', label: 'Čaká na teba' },
  { state: 'failed', label: 'Zlyhalo' },
  { state: 'working', label: 'Pracuje' },
  { state: 'done', label: 'Dokončené' },
];

const newestFirst = (left: AgentRun, right: AgentRun): number =>
  Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.id.localeCompare(right.id);

export const groupRuns = (overview: AgentOverview): AgentRunGroup[] => {
  const runs = overview.flatMap((snapshot) => snapshot.runs).sort(newestFirst);
  return GROUPS.map((group) => ({
    ...group,
    runs: runs.filter((run) => run.state === group.state),
  })).filter((group) => group.runs.length > 0);
};
