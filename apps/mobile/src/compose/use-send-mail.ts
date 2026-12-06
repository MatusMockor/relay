import { sendQueue } from '@relay/client';
import { type ComposerSession, mailSubjectOf, problemOf } from '@relay/client/mobile';
import { afterDelivery, deliverMail, queryKeys, repliedThread } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useDependencies } from '../composition/dependencies-context';
import { toastStore } from '../state/toast-store';
import { recoverFailed, recoverUncertain, restoreUndone } from './mail-recovery';
import { closeMail, outgoingMailOf } from './outgoing-mail';

const submitted = new WeakSet<ComposerSession['initial']>();

const isMissing = (queryClient: QueryClient, accountId: AccountId): boolean => {
  const accounts = queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts());
  return accounts?.every(({ id }) => id !== accountId) === true;
};

export const useSendMail = (): ((session: ComposerSession) => void) => {
  const { client, undoSendMs } = useDependencies();
  const queryClient = useQueryClient();
  return (session) => {
    if (submitted.has(session.initial) || problemOf(session) !== null) {
      return;
    }
    if (isMissing(queryClient, session.content.accountId)) {
      return;
    }
    submitted.add(session.initial);
    const mail = outgoingMailOf(session);
    const threadId = session.content.inReplyToThreadId;
    const replied = threadId === null ? null : repliedThread(queryClient, client, threadId);
    closeMail(mail);
    const deliver = async (): Promise<void> => {
      const outcome = await deliverMail(client, mail, null);
      if (outcome.kind === 'rejected') {
        recoverFailed(mail, outcome.error);
        return;
      }
      if (outcome.kind === 'uncertain') {
        recoverUncertain(mail);
        return;
      }
      await afterDelivery(client, queryClient, outcome, replied);
    };
    const pending = sendQueue.enqueue(undoSendMs, () => {
      toastStore.close(card);
      return deliver();
    });
    const card = toastStore.show('Ukážka: mail sa nikam neodoslal', {
      durationMs: undoSendMs,
      pinned: true,
      action: {
        label: 'Späť',
        about: `Odoslanie mailu, ${mailSubjectOf(mail)}`,
        run: () => {
          if (!pending.cancel()) {
            return;
          }
          restoreUndone(mail);
        },
      },
    });
  };
};
