import { sendQueue } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useDependencies } from '../composition/dependencies-context';
import { closeToast, showToast } from '../state/toast-store';
import { repliedThread } from './archive-replied';
import { type ComposerSession, problemOf } from './composer-session';
import { deliverMail } from './deliver-mail';
import { restoreUndone } from './mail-recovery';
import { closeMail, mailSubjectOf, outgoingMailOf } from './outgoing-mail';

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
    const pending = sendQueue.enqueue(undoSendMs, () => {
      closeToast(card);
      return deliverMail(client, queryClient, mail, replied);
    });
    const card = showToast('Ukážka: mail sa nikam neodoslal', {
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
