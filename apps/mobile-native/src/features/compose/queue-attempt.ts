import type { PendingSend } from '@relay/client';
import { appToasts } from '../../ui/toasts';
import { commitSend } from './commit-send';
import { reopenInComposer } from './reopen-in-composer';
import type { SendAttempt, SendContext } from './send-attempt';
import { SENDING_CARD, UNDO_LABEL, undoAbout } from './send-texts';

export const queueAttempt = (context: SendContext, attempt: SendAttempt): void => {
  const { sendQueue, undoSendMs, sends } = context.services;
  const queued: { pending: PendingSend | null } = { pending: null };
  sends.background.hold();
  const card = appToasts.show(SENDING_CARD, {
    durationMs: undoSendMs,
    pinned: true,
    action: {
      label: UNDO_LABEL,
      about: undoAbout(attempt.subject),
      run: () => {
        if (queued.pending?.cancel() !== true) {
          return;
        }
        sends.background.settled();
        void reopenInComposer(sends, attempt);
      },
    },
  });
  queued.pending = sendQueue.enqueue(undoSendMs, async () => {
    appToasts.close(card);
    try {
      await commitSend(context, attempt);
    } finally {
      sends.active.delete(attempt.id);
      sends.background.settled();
    }
  });
};
