import { holdUnsavedWork, type UnsavedText } from './unsaved-work';

export const holdUntilDone = (
  text: UnsavedText,
  done: Promise<unknown>,
  id: string = crypto.randomUUID(),
): (() => void) => {
  const release = holdUnsavedWork({ id, text: () => text, save: () => done });
  done.then(release, () => undefined);
  return release;
};
