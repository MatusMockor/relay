import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';

export type KeepReply = (reply: ReplyState) => Promise<void>;

const saves = new Set<Promise<void>>();
let dropping = false;
let endings = 0;

const track = (save: Promise<void>): void => {
  saves.add(save);
  void save.finally(() => {
    saves.delete(save);
  });
};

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

export const onReplyLeft = (keep: KeepReply): (() => void) =>
  useUiStore.subscribe((state, { reply }) => {
    if (dropping || reply === null || state.reply?.threadId === reply.threadId) {
      return;
    }
    track(keep(reply));
  });

export const areRepliesEnding = (): boolean => endings > 0;

export const endReplies = async (): Promise<void> => {
  endings += 1;
  try {
    closeReply();
    await Promise.all(saves);
  } finally {
    endings -= 1;
  }
  if (useUiStore.getState().reply !== null) {
    throw new Error('rozpísanú odpoveď sa nepodarilo uložiť');
  }
};
