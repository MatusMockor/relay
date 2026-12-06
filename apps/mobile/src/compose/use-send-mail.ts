import { sendQueue } from '@relay/client';
import { type ComposerSession, mailSubjectOf, problemOf } from '@relay/client/mobile';
import { afterDelivery, deliverMail, queryKeys, repliedThread } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useDependencies } from '../composition/dependencies-context';
import { toastStore } from '../state/toast-store';
import { recoverFailed, restoreUndone } from './mail-recovery';
import { closeMail, outgoingMailOf } from './outgoing-mail';
import { sendIdentityOf } from './send-identity';

const submitted = new WeakSet<ComposerSession['initial']>();

const cachedAccounts = (queryClient: QueryClient): readonly MailAccount[] | undefined =>
  queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts());

const isMissing = (queryClient: QueryClient, accountId: AccountId): boolean =>
  cachedAccounts(queryClient)?.every(({ id }) => id !== accountId) === true;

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
    const identity = sendIdentityOf(cachedAccounts(queryClient), session.content.accountId);
    const threadId = session.content.inReplyToThreadId;
    const replied = threadId === null ? null : repliedThread(queryClient, client, threadId);
    closeMail(mail);
    const deliver = async (): Promise<void> => {
      const outcome = await deliverMail(client, mail, identity);
      if (outcome.kind !== 'sent') {
        recoverFailed(mail, outcome.error);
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
