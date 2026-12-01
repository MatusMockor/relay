import { describeError, type MailClient } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import { showToast } from '../../state/toast-store';
import { keepAsDraft } from './deliver';

export interface CancelledSend {
  readonly content: DraftContent;
  readonly draftId: string | null;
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
  void keepAsDraft(client, message.content, message.draftId).then(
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
          returnCancelledSend(client, refresh, message);
        },
      });
    },
  );
};
