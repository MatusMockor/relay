import { sendQueue } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import type { DraftWriter } from '../../state/draft-writer';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';
import { createSendAttempt, type ReportFailure, type SendMail } from './send-attempt';

export interface QueuedSend {
  readonly undoMs: number;
  readonly sameSession: SessionGuard;
  readonly sending: string;
  readonly sent: string;
  readonly content: DraftContent;
  readonly writer: DraftWriter;
  readonly send: SendMail;
  readonly afterSent: () => Promise<void> | void;
  readonly onFailure: ReportFailure;
  readonly onUndo: () => void;
}

export const queueSend = (message: QueuedSend): void => {
  const attempt = createSendAttempt(message.content, message.writer);
  const pending = sendQueue.enqueue(message.undoMs, async () => {
    closeUndo(toastId);
    if ((await attempt.deliver(message.send, message.onFailure)) !== 'sent') {
      dismissToast(toastId);
      return;
    }
    attempt.forget();
    if (message.sameSession()) {
      settleToast(toastId, message.sent);
    }
    await message.afterSent();
  });
  const toastId = showToast(message.sending, {
    ms: null,
    undoMs: message.undoMs,
    undo: () => {
      if (pending.cancel()) {
        attempt.release();
        attempt.forget();
        message.onUndo();
      }
    },
  });
};
