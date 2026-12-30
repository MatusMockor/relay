import type { AgentOverview } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { AGENT_OVERVIEW_QUERY } from './agent-overview-cache';
import { isRunOf, type T3Thread } from './t3-thread';
import { useOpenRun } from './use-open-run';

export const useOpenT3Thread = (): ((thread: T3Thread) => void) => {
  const { platform } = useAppContext();
  const queryClient = useQueryClient();
  const openRun = useOpenRun();
  return useCallback(
    (thread) => {
      const run = queryClient
        .getQueryData<AgentOverview>(AGENT_OVERVIEW_QUERY)
        ?.flatMap(({ runs }) => runs)
        .find(isRunOf(thread));
      if (run === undefined) {
        platform.openExternal(thread.url);
        return;
      }
      openRun({ ...run, url: run.url ?? thread.url });
    },
    [openRun, platform, queryClient],
  );
};
