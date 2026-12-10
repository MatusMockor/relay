import type { PendingSend } from '@relay/client';
import { appToasts } from '../../ui/toasts';
import { type CommitResult, commitSend } from './commit-send';
import { reopenInComposer } from './reopen-in-composer';
import type { SendAttempt, SendContext } from './send-attempt';
import { SENDING_CARD, UNDO_LABEL, undoAbout } from './send-texts';

const runCommit = async (context: SendContext, attempt: SendAttempt): Promise<void> => {
  const { sends } = context.services;
  const result = await commitSend(context, attempt).catch((error: unknown): CommitResult => {
    sends.log(`The send ${attempt.id} failed unexpectedly: ${String(error)}`);
    return { kind: 'settled' };
  });
  sends.background.settled();
  if (result.kind === 'deferred') {
    queueAttempt(context, result.attempt);
    return;
  }
  sends.active.delete(attempt.id);
};

const enqueueCommit = (
  context: SendContext,
  attempt: SendAttempt,
  delayMs: number,
  started: () => void,
): PendingSend => {
  context.services.sends.background.hold();
  return context.services.sendQueue.enqueue(delayMs, () => {
    started();
    return runCommit(context, attempt);
  });
};

export const queueAttempt = (context: SendContext, attempt: SendAttempt): void => {
  const { undoSendMs, sends } = context.services;
  const queued: { pending: PendingSend | null } = { pending: null };
  const cancel = (): boolean => {
    if (queued.pending?.cancel() !== true) {
      return false;
    }
    sends.queued.delete(attempt.id);
    sends.background.settled();
    return true;
  };
  const card = appToasts.show(SENDING_CARD, {
    durationMs: null,
    pinned: true,
    action: {
      label: UNDO_LABEL,
      about: undoAbout(attempt.subject),
      run: () => {
        if (!cancel()) {
          return;
        }
        void reopenInComposer(sends, attempt);
      },
    },
  });
  sends.queued.add(attempt.id, {
    accountId: attempt.mail.session.content.accountId,
    cancel: () => {
      if (!cancel()) {
        return;
      }
      appToasts.close(card);
      sends.active.delete(attempt.id);
    },
  });
  queued.pending = enqueueCommit(context, attempt, undoSendMs, () => {
    sends.queued.delete(attempt.id);
    appToasts.close(card);
  });
};
