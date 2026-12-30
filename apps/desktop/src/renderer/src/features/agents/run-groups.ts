import type { AgentOverview, AgentRun, AgentRunState } from '@relay/shared';
import { RUN_STATE } from './source-meta';

export interface AgentRunGroup {
  readonly state: AgentRunState;
  readonly label: string;
  readonly runs: readonly AgentRun[];
}

const ORDER: readonly AgentRunState[] = ['needsMe', 'failed', 'working', 'done'];

const newestFirst = (left: AgentRun, right: AgentRun): number =>
  Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.id.localeCompare(right.id);

export const groupRuns = (overview: AgentOverview): AgentRunGroup[] => {
  const runs = overview.flatMap((snapshot) => snapshot.runs).sort(newestFirst);
  return ORDER.map((state) => ({
    state,
    label: RUN_STATE[state].label,
    runs: runs.filter((run) => run.state === state),
  })).filter((group) => group.runs.length > 0);
};
