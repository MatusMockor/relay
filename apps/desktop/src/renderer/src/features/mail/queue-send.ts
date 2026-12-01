import { sendQueue } from '@relay/client';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';

const SENDING_TOAST_MS = 60_000;

export interface QueuedSend {
  readonly undoMs: number;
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
    settleToast(toastId, message.sent);
    await message.afterSent();
  });
  const toastId = showToast(message.sending, {
    ms: SENDING_TOAST_MS,
    undoMs: message.undoMs,
    undo: () => {
      if (pending.cancel()) {
        message.onUndo();
      }
    },
  });
};
