import type { AgentSourceKind } from '@relay/shared';
import { useDetailsInMemory } from '../../agent-work/live/work-store';
import { useAgentOverview, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { NO_MATCHES, type ShownMatches, shownMatches } from '../shown-matches';
import { matchingWork, type WorkMatch } from './work-matches';

export interface RunResults extends ShownMatches<WorkMatch> {
  readonly status: 'idle' | 'pending' | 'ready' | 'error';
}

const IDLE: RunResults = { ...NO_MATCHES, status: 'idle' };

export const useRunResults = (
  query: string,
  sources: readonly AgentSourceKind[],
  limit: number,
): RunResults => {
  const client = useVisibleAgentClient();
  const { data, isError } = useAgentOverview(client);
  const details = useDetailsInMemory();
  if (client === null || query.trim() === '' || sources.length === 0) {
    return IDLE;
  }
  if (data !== undefined && data.length > 0) {
    return {
      ...shownMatches(matchingWork(data, details, sources, query), limit),
      status: 'ready',
    };
  }
  return { ...IDLE, status: isError ? 'error' : 'pending' };
};
