import type { AgentOverview } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { markUnreadRunOpened } from '../next/seen-runs-store';
import { AGENT_OVERVIEW_QUERY } from './agent-overview-cache';
import { runKeyOf } from './run-key';
import { isRunOf, type T3Thread } from './t3-thread';
import { useOpenRun } from './use-open-run';

const rememberUnread = ({ runId }: T3Thread, now: Date): void => {
  if (runId !== null) {
    markUnreadRunOpened(runKeyOf({ source: 't3', id: runId }), now);
  }
};

export const useOpenT3Thread = (): ((thread: T3Thread) => void) => {
  const { platform, now } = useAppContext();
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
        rememberUnread(thread, now?.() ?? new Date());
        return;
      }
      openRun({ ...run, url: run.url ?? thread.url });
    },
    [now, openRun, platform, queryClient],
  );
};
