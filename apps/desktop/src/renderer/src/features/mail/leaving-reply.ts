import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';

export type KeepReply = (reply: ReplyState) => Promise<void>;

const saves = new Set<Promise<void>>();
let dropping = false;
let endings = 0;

const track = (save: Promise<void>): void => {
  const forget = () => {
    saves.delete(save);
  };
  saves.add(save);
  save.then(forget, forget);
};

const settleSaves = async (): Promise<void> => {
  while (saves.size > 0) {
    await Promise.all(saves);
  }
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

export const onceReplyClosed = (run: () => void): void => {
  if (useUiStore.getState().reply === null) {
    run();
    return;
  }
  const stop = useUiStore.subscribe(({ reply }) => {
    if (reply !== null) {
      return;
    }
    stop();
    track(
      Promise.resolve().then(() => {
        onceReplyClosed(run);
      }),
    );
  });
};

export const areRepliesEnding = (): boolean => endings > 0;

export const endReplies = async (): Promise<void> => {
  endings += 1;
  try {
    closeReply();
    await settleSaves();
  } finally {
    endings -= 1;
  }
  if (useUiStore.getState().reply !== null) {
    throw new Error('rozpísanú odpoveď sa nepodarilo uložiť');
  }
};
