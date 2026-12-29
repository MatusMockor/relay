export type SaveWork = () => Promise<unknown>;

const NOTHING_SAVED = undefined;

const unsaved = new Set<SaveWork>();
const editors = new Set<SaveWork>();

export const nothingToSave = (): Promise<undefined> => Promise.resolve(NOTHING_SAVED);

export const holdUnsavedWork = (save: SaveWork): (() => void) => {
  unsaved.add(save);
  return () => {
    unsaved.delete(save);
  };
};

export const holdEditor = (save: SaveWork): (() => void) => {
  const release = holdUnsavedWork(save);
  editors.add(save);
  return () => {
    release();
    editors.delete(save);
  };
};

export const saveUnsavedWork = async (): Promise<void> => {
  const saves = [...unsaved];
  unsaved.clear();
  await Promise.allSettled(saves.map((save) => save()));
};

export const saveEditors = async (): Promise<boolean> => {
  const saved = await Promise.all([...editors].map((save) => save()));
  return saved.some((result) => result !== NOTHING_SAVED);
};
