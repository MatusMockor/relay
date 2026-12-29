import { describeError, type MailClient } from '@relay/client';
import type { SessionGuard } from '../../session/session-guard';
import { holdUntilDone } from '../../state/hold-until-done';
import { showToast } from '../../state/toast-store';
import type { UnsavedText } from '../../state/unsaved-work';
import { keepAsDraft } from './deliver';

export interface CancelledSend {
  readonly text: UnsavedText;
  readonly sameSession: SessionGuard;
  readonly editorBusy: () => boolean;
  readonly reopen: () => void;
}

export const returnCancelledSend = (
  client: MailClient,
  refresh: () => void,
  message: CancelledSend,
): void => {
  if (!message.sameSession()) {
    return;
  }
  if (!message.editorBusy()) {
    message.reopen();
    return;
  }
  const saving = keepAsDraft(client, message.text.content, message.text.draftId);
  const release = holdUntilDone(message.text, saving);
  void saving.then(
    () => {
      if (!message.sameSession()) {
        return;
      }
      refresh();
      showToast('Odoslanie zrušené, správa je v Konceptoch');
    },
    (error: unknown) => {
      if (!message.sameSession()) {
        return;
      }
      showToast(`Zrušená správa nie je uložená: ${describeError(error)}`, {
        ms: null,
        undoMs: Number.POSITIVE_INFINITY,
        undo: () => {
          release();
          returnCancelledSend(client, refresh, message);
        },
      });
    },
  );
};
