import { type ThreadActionId, threadActions } from '@relay/client/mobile';
import { queryKeys, readSettledSnapshot, useAccounts, useOwnEmails } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { RootNavigation, ThreadOrigin } from '../../navigation/routes';
import { useAppMailActions } from '../actions/use-app-mail-actions';
import { useComposerSessions } from '../compose/composer-sessions';

export interface ThreadCommands {
  readonly done: () => void;
  readonly returnToInbox: () => void;
  readonly remind: () => void;
  readonly reply: () => void;
}

export const useThreadCommands = (threadId: ThreadId, origin: ThreadOrigin): ThreadCommands => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const mail = useAppMailActions();
  const { emails, ready } = useOwnEmails();
  const accounts = useAccounts().data ?? [];
  const openReply = useComposerSessions((state) => state.openReply);

  const detailFor = (action: ThreadActionId): ThreadDetail | null => {
    const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(threadId));
    if (!ready || detail === undefined || !threadActions(detail, emails).includes(action)) {
      return null;
    }
    return detail;
  };

  const leave = (action: ThreadActionId, apply: (thread: ThreadSummary) => void): void => {
    const detail = detailFor(action);
    if (detail === null) {
      return;
    }
    apply(readSettledSnapshot(queryClient, detail.thread));
    navigation.goBack();
  };

  return {
    done: () => {
      leave('done', mail.done);
    },
    returnToInbox: () => {
      leave('return', mail.returnToInbox);
    },
    remind: () => {
      if (detailFor('remind') === null) {
        return;
      }
      navigation.navigate('Reminder', { threadId, from: 'thread' });
    },
    reply: () => {
      const detail = detailFor('reply');
      if (detail === null || accounts.length === 0) {
        return;
      }
      navigation.navigate('Compose', { sessionId: openReply(detail, accounts, origin) });
    },
  };
};
