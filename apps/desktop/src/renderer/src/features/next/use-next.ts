import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { AGENT_OVERVIEW_QUERY } from '../agents/agent-overview-cache';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { attentionRuns, messageItems } from './next-model';
import { checkSeenRuns } from './seen-runs-store';
import { useNextAgents, useNextMessages } from './use-next-sources';

const useFollowedAgents = (): void => {
  const client = useVisibleAgentClient();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      client?.follow(() => {
        void queryClient.invalidateQueries({ queryKey: AGENT_OVERVIEW_QUERY });
      }),
    [client, queryClient],
  );
};

export const useNextCount = (): number => {
  useFollowedAgents();
  const { attention, entries } = useNextMessages();
  const { runs, overview } = useNextAgents();
  useEffect(() => {
    checkSeenRuns(overview);
  }, [overview]);
  return useMemo(
    () => messageItems(attention, entries).length + attentionRuns(runs).length,
    [attention, entries, runs],
  );
};
