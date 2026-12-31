import type { DraftWriter } from './draft-writer';
import { holdUnsavedWork } from './unsaved-work';
import type { UnsavedText } from './unsaved-text';

export const holdUntilDone = (
  text: UnsavedText,
  done: Promise<unknown>,
  writer: Pick<DraftWriter, 'current' | 'save'>,
  copyable = true,
): (() => void) => {
  let held = true;
  const stop = holdUnsavedWork({
    id: crypto.randomUUID(),
    text: () => text,
    draftId: writer.current,
    copyable: () => copyable,
    save: ({ content }) => done.catch(() => (held ? writer.save(content) : null)),
  });
  const release = () => {
    held = false;
    stop();
  };
  done.then(release, () => undefined);
  return release;
};
