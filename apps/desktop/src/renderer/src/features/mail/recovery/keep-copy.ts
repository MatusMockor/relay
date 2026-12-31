import type { RecoveryCopies } from '../../../platform/recovery-copies';
import type { UnsavedText } from '../../../state/unsaved-text';
import { loadRecovered, useRecoveredStore } from './recovered-store';

export const keepCopy = async (stored: RecoveryCopies, text: UnsavedText): Promise<boolean> => {
  const id = crypto.randomUUID();
  try {
    await stored.put({ ...text, id, savedAt: new Date().toISOString() });
  } catch {
    return false;
  }
  await loadRecovered(stored);
  return useRecoveredStore.getState().copies?.some((copy) => copy.id === id) ?? false;
};
