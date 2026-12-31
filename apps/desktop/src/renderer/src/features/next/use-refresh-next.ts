import { describeError } from '@relay/client';
import { chatKeys, queryKeys } from '@relay/client/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { showToast } from '../../state/toast-store';
import { AGENT_OVERVIEW_QUERY } from '../agents/agent-overview-cache';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useSourceReports } from '../connect/source-reports';
import { syncMail } from '../mail/sync-mail';
import { useMailPresence } from '../sources/use-mail-presence';

const showFailure = (error: unknown): void => {
  showToast(describeError(error));
};

const useReadAgents = (): (() => Promise<void>) => {
  const queryClient = useQueryClient();
  const client = useVisibleAgentClient();
  return useCallback(async () => {
    if (client === null) {
      return;
    }
    queryClient.setQueryData(AGENT_OVERVIEW_QUERY, await client.refresh());
  }, [client, queryClient]);
};

export const useRefreshRuns = () =>
  useMutation({ networkMode: 'always', mutationFn: useReadAgents(), onError: showFailure });

export const useRefreshNext = () => {
  const queryClient = useQueryClient();
  const readAgents = useReadAgents();
  const connected = useSourceReports().mail === 'connected';
  const hasMail = useMailPresence() === 'shown' && connected;
  const readMail = async (): Promise<void> => {
    if (hasMail) {
      await syncMail();
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
  };
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      await Promise.all([
        readAgents(),
        readMail(),
        queryClient.invalidateQueries({ queryKey: chatKeys.connections() }),
        queryClient.invalidateQueries({ queryKey: chatKeys.conversations() }),
      ]);
    },
    onError: showFailure,
  });
};
