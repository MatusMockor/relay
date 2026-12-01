import { queryKeys, type ThreadActionInput } from '@relay/client/react';
import type { MailAccount, ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import { type Mutation, useQueryClient } from '@tanstack/react-query';
import { replySession } from '../compose/composer-session';
import { useMailActions } from '../mail/actions/use-mail-actions';
import { isCompletionBusy } from '../state/completion-store';
import { type MobileTab, useMobileUi } from '../state/mobile-ui-store';
import { useCompleteThread } from '../tasks/use-complete-thread';
import { type ThreadActionId, threadActions } from './thread-actions';

export interface ThreadCommands {
  readonly done: () => void;
  readonly returnToInbox: () => void;
  readonly remind: (at: Date) => void;
  readonly reply: () => void;
}

const marksRead =
  (threadId: ThreadId) =>
  ({ state }: Mutation): boolean => {
    const input = state.variables as Partial<ThreadActionInput> | undefined;
    return input?.threadId === threadId && input.action?.type === 'markRead';
  };

export const useThreadCommands = (
  threadId: ThreadId,
  origin: MobileTab,
  ownEmails: ReadonlySet<string>,
): ThreadCommands => {
  const queryClient = useQueryClient();
  const mail = useMailActions();
  const completeThread = useCompleteThread();

  const detailFor = (action: ThreadActionId): ThreadDetail | null => {
    if (isCompletionBusy(threadId)) {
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
    const markingRead = queryClient.isMutating({ predicate: marksRead(threadId) }) > 0;
    apply(markingRead ? { ...detail.thread, unread: false } : detail.thread);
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
