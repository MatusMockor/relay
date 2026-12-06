import { replySession, type ThreadActionId, threadActions } from '@relay/client/mobile';
import { queryKeys, readSettledSnapshot } from '@relay/client/react';
import type { MailAccount, ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMobileMailActions } from '../mail/actions/use-mobile-mail-actions';
import { completionStore } from '../state/completions';
import { type MobileTab, useMobileUi } from '../state/mobile-ui-store';
import { useMobileCompleteThread } from '../tasks/use-mobile-complete-thread';

export interface ThreadCommands {
  readonly done: () => void;
  readonly returnToInbox: () => void;
  readonly remind: (at: Date) => void;
  readonly reply: () => void;
}

export const useThreadCommands = (
  threadId: ThreadId,
  origin: MobileTab,
  ownEmails: ReadonlySet<string>,
): ThreadCommands => {
  const queryClient = useQueryClient();
  const mail = useMobileMailActions();
  const completeThread = useMobileCompleteThread();

  const detailFor = (action: ThreadActionId): ThreadDetail | null => {
    if (completionStore.isBusy(threadId)) {
      return null;
    }
    const { opened } = useMobileUi.getState();
    const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(threadId));
    if (opened?.threadId !== threadId || detail === undefined) {
      return null;
    }
    return threadActions(detail, ownEmails).includes(action) ? detail : null;
  };

  const finish = (action: ThreadActionId, apply: (thread: ThreadSummary) => void): void => {
    const detail = detailFor(action);
    if (detail === null) {
      return;
    }
    apply(readSettledSnapshot(queryClient, detail.thread));
    useMobileUi.getState().closeThread();
  };

  const reply = (): void => {
    const detail = detailFor('reply');
    const accounts = queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts()) ?? [];
    if (detail === null || accounts.length === 0) {
      return;
    }
    useMobileUi.getState().openComposer(replySession(detail, accounts));
  };

  return {
    done: () => {
      finish('done', origin === 'tasks' ? completeThread : mail.done);
    },
    returnToInbox: () => {
      finish('return', mail.returnToInbox);
    },
    remind: (at) => {
      finish('remind', (thread) => {
        mail.remind(thread, at);
      });
    },
    reply,
  };
};
