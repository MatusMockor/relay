import { useMemo } from 'react';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentStream } from '../agents/use-agent-stream';
import { waitingMessages } from './next-messages';
import { attentionRuns } from './next-model';
import { useNextAgents, useNextMessages } from './use-next-sources';

export const useNextCount = (): number => {
  useAgentStream(useVisibleAgentClient());
  const { attention, entries } = useNextMessages();
  const { runs } = useNextAgents();
  return useMemo(
    () => waitingMessages(attention, entries).personal.length + attentionRuns(runs).length,
    [attention, entries, runs],
  );
};
