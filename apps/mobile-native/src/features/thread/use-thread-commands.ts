import { type ThreadActionId, threadActions } from '@relay/client/mobile';
import { queryKeys, readSettledSnapshot, useAccounts, useOwnEmails } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { RootNavigation, ThreadOrigin } from '../../navigation/routes';
import { useAppDeleteForever } from '../actions/use-app-delete-forever';
import { useAppMailActions } from '../actions/use-app-mail-actions';
import { useComposerSessions } from '../compose/composer-sessions';
import { appCompletions } from '../tasks/completions';
import { useAppCompleteThread } from '../tasks/use-app-complete-thread';
import { confirmDeleteForever } from './confirm-delete-forever';

export type ThreadCommand = () => boolean;

export interface ThreadCommands {
  readonly done: ThreadCommand;
  readonly returnToInbox: ThreadCommand;
  readonly remind: ThreadCommand;
  readonly trash: ThreadCommand;
  readonly deleteForever: ThreadCommand;
  readonly reply: ThreadCommand;
}

export const useThreadCommands = (threadId: ThreadId, origin: ThreadOrigin): ThreadCommands => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const mail = useAppMailActions();
  const deleteForever = useAppDeleteForever();
  const completeThread = useAppCompleteThread();
  const { emails, ready } = useOwnEmails();
  const accounts = useAccounts().data ?? [];
  const openReply = useComposerSessions((state) => state.openReply);

  const detailFor = (action: ThreadActionId): ThreadDetail | null => {
    if (appCompletions.isBusy(threadId)) {
      return null;
    }
    const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(threadId));
    if (!ready || detail === undefined || !threadActions(detail, emails, origin).includes(action)) {
      return null;
    }
    return detail;
  };

  const leave = (action: ThreadActionId, apply: (thread: ThreadSummary) => void): boolean => {
    const detail = detailFor(action);
    if (detail === null) {
      return false;
    }
    apply(readSettledSnapshot(queryClient, detail.thread));
    navigation.goBack();
    return true;
  };

  return {
    done: () => leave('done', origin === 'tasks' ? completeThread : mail.done),
    returnToInbox: () => leave('return', mail.returnToInbox),
    trash: () => leave('trash', mail.trash),
    deleteForever: () => {
      if (detailFor('deleteForever') === null) {
        return false;
      }
      confirmDeleteForever(() => leave('deleteForever', deleteForever));
      return false;
    },
    remind: () => {
      if (detailFor('remind') === null) {
        return false;
      }
      navigation.navigate('Reminder', { threadId, from: 'thread' });
      return true;
    },
    reply: () => {
      const detail = detailFor('reply');
      if (detail === null || accounts.length === 0) {
        return false;
      }
      navigation.navigate('Compose', { sessionId: openReply(detail, accounts, origin) });
      return true;
    },
  };
};
