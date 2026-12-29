import { sendQueue } from '@relay/client';
import type { DraftId } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import { holdUntilDone } from '../../state/hold-until-done';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';
import { holdUnsavedWork, type UnsavedText } from '../../state/unsaved-work';
import {
  forgetReturned,
  nameReturnedDraft,
  rememberReturned,
  returnedSendOf,
} from './returned-sends';

export interface QueuedSend {
  readonly undoMs: number;
  readonly sameSession: SessionGuard;
  readonly sending: string;
  readonly sent: string;
  readonly text: UnsavedText;
  readonly inFlight: UnsavedText;
  readonly send: () => Promise<unknown>;
  readonly keep: () => Promise<DraftId>;
  readonly afterSent: () => Promise<void> | void;
  readonly onFailure: (error: unknown) => Promise<boolean>;
  readonly onUndo: () => void;
}

type Outcome = 'sent' | 'kept' | 'lost';

const isSafe = (outcome: Outcome): Promise<void> =>
  outcome === 'lost' ? Promise.reject(new Error('Správa nie je uložená')) : Promise.resolve();

export const queueSend = (message: QueuedSend): void => {
  const returned = returnedSendOf(message.text.content, message.text.draftId);
  const deliverOrReport = (): Promise<Outcome> =>
    message.send().then(
      () => 'sent',
      async (error: unknown) => ((await message.onFailure(error)) ? 'kept' : 'lost'),
    );
  const forget = () => {
    forgetReturned(new Set([returned.id]));
  };
  const release = holdUnsavedWork({
    id: returned.id,
    text: () => message.text,
    save: async () => {
      rememberReturned(returned);
      nameReturnedDraft(returned.id, await message.keep());
    },
  });
  const pending = sendQueue.enqueue(message.undoMs, async () => {
    closeUndo(toastId);
    const delivery = deliverOrReport();
    holdUntilDone(message.inFlight, delivery.then(isSafe), returned.id);
    release();
    if ((await delivery) !== 'sent') {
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
