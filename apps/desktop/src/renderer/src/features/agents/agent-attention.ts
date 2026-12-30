import type {
  AgentOverview,
  AgentRunState,
  AgentSourceKind,
  AgentSourceSnapshot,
} from '@relay/shared';
import { isOutdated } from './outdated-runs';

export type AgentAttention = Exclude<AgentRunState, 'done'>;

const MOST_URGENT_FIRST: readonly AgentAttention[] = ['needsMe', 'failed', 'working'];

const knownStates = ({ runs }: AgentSourceSnapshot): readonly AgentRunState[] =>
  runs.filter((run) => run.state !== 'working' || !isOutdated(run)).map(({ state }) => state);

export const agentAttention = (
  overview: AgentOverview,
  source: AgentSourceKind | null,
): AgentAttention | null => {
  const states = overview
    .filter((snapshot) => source === null || snapshot.source === source)
    .flatMap(knownStates);
  return MOST_URGENT_FIRST.find((state) => states.includes(state)) ?? null;
};
