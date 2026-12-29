import { describeError } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import type { DraftWriter } from '../../state/draft-writer';
import { holdUntilDone } from '../../state/hold-until-done';
import { showToast } from '../../state/toast-store';
import { writtenText } from '../../state/unsaved-text';

export interface CancelledSend {
  readonly content: DraftContent;
  readonly writer: DraftWriter;
  readonly sameSession: SessionGuard;
  readonly editorBusy: () => boolean;
  readonly reopen: () => void;
}

export const returnCancelledSend = (refresh: () => void, message: CancelledSend): void => {
  if (!message.sameSession()) {
    return;
  }
  if (!message.editorBusy()) {
    message.reopen();
    return;
  }
  const { content, writer } = message;
  const saving = writer.save(content);
  const release = holdUntilDone(writtenText(content), saving, writer);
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
          returnCancelledSend(refresh, message);
        },
      });
    },
  );
};
