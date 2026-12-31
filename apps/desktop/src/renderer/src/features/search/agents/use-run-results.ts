import type { AgentRun, AgentSourceKind } from '@relay/shared';
import { useAgentOverview, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { NO_MATCHES, type ShownMatches, shownMatches } from '../shown-matches';
import { matchingRuns } from './run-matches';

export interface RunResults extends ShownMatches<AgentRun> {
  readonly status: 'idle' | 'pending' | 'ready' | 'error';
}

const IDLE: RunResults = { ...NO_MATCHES, status: 'idle' };

export const useRunResults = (query: string, sources: readonly AgentSourceKind[]): RunResults => {
  const client = useVisibleAgentClient();
  const { data, isError } = useAgentOverview(client);
  if (client === null || query.trim() === '' || sources.length === 0) {
    return IDLE;
  }
  if (data !== undefined && data.length > 0) {
    return { ...shownMatches(matchingRuns(data, sources, query)), status: 'ready' };
  }
  return { ...IDLE, status: isError ? 'error' : 'pending' };
};
