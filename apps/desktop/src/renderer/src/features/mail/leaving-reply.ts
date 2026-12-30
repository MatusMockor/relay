import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';

let dropping = false;

export const closeReply = (): void => {
  setUi({ reply: null });
};

export const dropReply = (): void => {
  dropping = true;
  try {
    closeReply();
  } finally {
    dropping = false;
  }
};

export const onReplyLeft = (keep: (reply: ReplyState) => void): (() => void) =>
  useUiStore.subscribe((state, { reply }) => {
    if (dropping || reply === null || state.reply?.threadId === reply.threadId) {
      return;
    }
    keep(reply);
  });
