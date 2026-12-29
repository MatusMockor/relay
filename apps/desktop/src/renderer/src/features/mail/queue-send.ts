import { sendQueue } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { SessionGuard } from '../../session/session-guard';
import type { DraftWriter } from '../../state/draft-writer';
import { closeUndo, dismissToast, settleToast, showToast } from '../../state/toast-store';
import { writtenText } from '../../state/unsaved-text';
import { holdUnsavedWork } from '../../state/unsaved-work';
import {
  forgetReturned,
  nameReturnedDraft,
  rememberReturned,
  returnedSendOf,
} from './returned-sends';

export type AnnounceMessageId = (messageIdHeader: string | null) => void;

export interface QueuedSend {
  readonly undoMs: number;
  readonly sameSession: SessionGuard;
  readonly sending: string;
  readonly sent: string;
  readonly content: DraftContent;
  readonly writer: DraftWriter;
  readonly send: (announce: AnnounceMessageId) => Promise<unknown>;
  readonly afterSent: () => Promise<void> | void;
  readonly onFailure: (error: unknown) => Promise<boolean>;
  readonly onUndo: () => void;
}

type Outcome = 'sent' | 'kept' | 'lost';

export const queueSend = (message: QueuedSend): void => {
  const { content, writer } = message;
  const returned = returnedSendOf(content, writer.current());
  let text = writtenText(content);
  let delivery: Promise<Outcome> | null = null;
  const deliverOrReport = (): Promise<Outcome> => {
    text = { ...text, stage: 'sending' };
    const announce: AnnounceMessageId = (messageIdHeader) => {
      text = { ...text, messageIdHeader };
    };
    return message.send(announce).then(
      () => 'sent',
      async (error: unknown) => ((await message.onFailure(error)) ? 'kept' : 'lost'),
    );
  };
  const forget = () => {
    forgetReturned(new Set([returned.id]));
  };
  const keep = async () => {
    rememberReturned({ ...returned, draftId: writer.current() });
    nameReturnedDraft(returned.id, await writer.save(content));
  };
  const release = holdUnsavedWork({
    id: returned.id,
    text: () => text,
    draftId: writer.current,
    save: async () => {
      if (delivery === null || (await delivery) === 'lost') {
        await keep();
      }
    },
  });
  const pending = sendQueue.enqueue(message.undoMs, async () => {
    closeUndo(toastId);
    delivery = deliverOrReport();
    const outcome = await delivery;
    if (outcome !== 'lost') {
      release();
    }
    if (outcome !== 'sent') {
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
