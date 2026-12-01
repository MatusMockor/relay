import { sendQueue } from '@relay/client';
import type { SessionGuard } from '../../session/session-guard';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';

export interface QueuedSend {
  readonly undoMs: number;
  readonly sameSession: SessionGuard;
  readonly sending: string;
  readonly sent: string;
  readonly send: () => Promise<unknown>;
  readonly afterSent: () => Promise<void> | void;
  readonly onFailure: (error: unknown) => Promise<void>;
  readonly onUndo: () => void;
}

export const queueSend = (message: QueuedSend): void => {
  const deliverOrReport = (): Promise<boolean> =>
    message.send().then(
      () => true,
      async (error: unknown) => {
        await message.onFailure(error);
        return false;
      },
    );
  const pending = sendQueue.enqueue(message.undoMs, async () => {
    closeUndo(toastId);
    if (!(await deliverOrReport())) {
      dismissToast(toastId);
      return;
    }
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
        message.onUndo();
      }
    },
  });
};
