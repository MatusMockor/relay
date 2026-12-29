export type SaveWork = () => Promise<unknown>;

const unsaved = new Set<SaveWork>();

export const holdUnsavedWork = (save: SaveWork): (() => void) => {
  unsaved.add(save);
  return () => {
    unsaved.delete(save);
  };
};

export const saveUnsavedWork = (): void => {
  const saves = [...unsaved];
  unsaved.clear();
  saves.forEach((save) => {
    void save().catch(() => undefined);
  });
};
