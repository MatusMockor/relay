import type { RecoveryCopies } from '../platform/recovery-copies';
import { hasWords, versionOf } from './unsaved-text';
import {
  type DueWork,
  isCurrent,
  saveInTurn,
  type UnsavedWork,
  unsavedSince,
  type Versions,
} from './unsaved-work';

export interface SaveAttempt {
  readonly finished: Promise<void>;
  readonly unsafe: () => readonly DueWork[];
  readonly abandon: () => void;
}

export const startSaving = (copies: RecoveryCopies): SaveAttempt => {
  const attempted: Versions = new Map();
  const safe: Versions = new Map();
  const copied = new Set<UnsavedWork>();
  const putCopy = async ({ work, text }: DueWork): Promise<void> => {
    if (!hasWords(text) || work.copyable?.() === false) {
      return;
    }
    await copies.put({ ...text, id: work.id, savedAt: new Date().toISOString() });
    copied.add(work);
    safe.set(work, versionOf(text));
  };
  const removeCopy = async (work: UnsavedWork): Promise<void> => {
    await copies.remove(work.id);
    copied.delete(work);
  };
  const save = async (due: DueWork): Promise<void> => {
    attempted.set(due.work, versionOf(due.text));
    await putCopy(due).catch(() => undefined);
    await saveInTurn(due);
    safe.set(due.work, versionOf(due.text));
    if (isCurrent(due)) {
      await removeCopy(due.work);
    }
  };
  const saveAll = async (): Promise<void> => {
    let due = unsavedSince(attempted);
    while (due.length > 0) {
      await Promise.allSettled(due.map(save));
      due = unsavedSince(attempted);
    }
  };
  return {
    finished: saveAll(),
    unsafe: () => unsavedSince(safe).filter(({ text }) => hasWords(text)),
    abandon: () => {
      copied.forEach((work) => {
        void removeCopy(work).catch(() => undefined);
      });
    },
  };
};
