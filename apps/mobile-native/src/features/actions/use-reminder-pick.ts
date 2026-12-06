import { isNotFound } from '@relay/client';
import { queryKeys, readSettledSnapshot, useClient } from '@relay/client/react';
import type { ThreadDetail, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { appToasts } from '../../ui/toasts';
import { useAppMailActions } from './use-app-mail-actions';
import type { ReminderExit } from './use-reminder-exit';
import { inboxThreadOf } from './use-reminder-thread';

export const REMIND_CHECK_FAILED = 'Pripomienku sa nepodarilo nastaviť. Skús to znova.';

type CurrentThread = ThreadDetail | 'gone' | 'failed';

export const useReminderPick = (threadId: ThreadId, exit: ReminderExit) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { remind } = useAppMailActions();
  const checking = useRef(false);

  const current = async (): Promise<CurrentThread> => {
    try {
      return await queryClient.fetchQuery({
        queryKey: queryKeys.thread(threadId),
        queryFn: () => client.getThread(threadId),
        staleTime: 0,
      });
    } catch (error) {
      return isNotFound(error) ? 'gone' : 'failed';
    }
  };

  const apply = async (date: Date): Promise<void> => {
    const detail = await current();
    if (detail === 'failed') {
      appToasts.show(REMIND_CHECK_FAILED);
      return;
    }
    const thread = detail === 'gone' ? null : inboxThreadOf(detail);
    if (thread === null) {
      exit.close();
      return;
    }
    remind(readSettledSnapshot(queryClient, thread), date);
    exit.closeAfterPick();
  };

  return (date: Date): void => {
    if (checking.current) {
      return;
    }
    checking.current = true;
    void apply(date).finally(() => {
      checking.current = false;
    });
  };
};
