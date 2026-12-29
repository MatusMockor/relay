import { sendQueue } from '@relay/client';
import type { DraftId } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';
import { holdUnsavedWork } from '../../state/unsaved-work';
import {
  forgetReturned,
  nameReturnedDraft,
  rememberReturned,
  type ReturnedSend,
} from './returned-sends';

export interface QueuedSend {
  readonly undoMs: number;
  readonly sameSession: SessionGuard;
  readonly sending: string;
  readonly sent: string;
  readonly send: () => Promise<unknown>;
  readonly keep: () => Promise<DraftId>;
  readonly returned: ReturnedSend;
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
  const forget = () => {
    forgetReturned(new Set([message.returned.id]));
  };
  const release = holdUnsavedWork(async () => {
    rememberReturned(message.returned);
    nameReturnedDraft(message.returned.id, await message.keep());
  });
  const pending = sendQueue.enqueue(message.undoMs, async () => {
    release();
    closeUndo(toastId);
    if (!(await deliverOrReport())) {
      dismissToast(toastId);
      return;
    }
    forget();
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
        release();
        forget();
        message.onUndo();
      }
    },
  });
};
