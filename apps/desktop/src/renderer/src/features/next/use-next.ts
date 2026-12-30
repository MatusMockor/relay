import { useEffect, useMemo } from 'react';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentStream } from '../agents/use-agent-stream';
import { attentionRuns, messageItems } from './next-model';
import { checkSeenRuns } from './seen-runs-store';
import { useNextAgents, useNextMessages } from './use-next-sources';

export const useNextCount = (): number => {
  useAgentStream(useVisibleAgentClient());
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
