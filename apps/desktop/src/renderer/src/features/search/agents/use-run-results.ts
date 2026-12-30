import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { useQuery } from '@tanstack/react-query';
import { AGENT_OVERVIEW_QUERY } from '../../agents/agent-overview-cache';
import { NO_MATCHES, type ShownMatches, shownMatches } from '../shown-matches';
import { matchingRuns } from './run-matches';

export interface RunResults extends ShownMatches<AgentRun> {
  readonly status: 'idle' | 'pending' | 'ready' | 'error' | 'notLoaded';
}

const IDLE: RunResults = { ...NO_MATCHES, status: 'idle' };

export const useRunResults = (query: string, sources: readonly AgentSourceKind[]): RunResults => {
  const loaded = useQuery<AgentOverview>({
    queryKey: AGENT_OVERVIEW_QUERY,
    enabled: false,
    networkMode: 'always',
  });
  if (query.trim() === '' || sources.length === 0) {
    return IDLE;
  }
  if (loaded.data !== undefined) {
    return { ...shownMatches(matchingRuns(loaded.data, sources, query)), status: 'ready' };
  }
  if (loaded.isError) {
    return { ...IDLE, status: 'error' };
  }
  return { ...IDLE, status: loaded.isFetching ? 'pending' : 'notLoaded' };
};
