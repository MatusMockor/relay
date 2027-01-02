import { useMemo } from 'react';
import { usePostponedKeys } from '../agents/postponed/use-postponed';
import { runKeyOf } from '../agents/run-key';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentStream } from '../agents/use-agent-stream';
import { waitingMessages } from './next-messages';
import { attentionRuns } from './next-model';
import { useNextAgents, useNextMessages } from './use-next-sources';

export const useNextCount = (): number => {
  useAgentStream(useVisibleAgentClient());
  const { attention, entries } = useNextMessages();
  const { overview } = useNextAgents();
  const postponed = usePostponedKeys(overview);
  return useMemo(
    () =>
      waitingMessages(attention, entries).personal.length +
      attentionRuns(overview).filter((run) => !postponed.has(runKeyOf(run))).length,
    [attention, entries, overview, postponed],
  );
};
