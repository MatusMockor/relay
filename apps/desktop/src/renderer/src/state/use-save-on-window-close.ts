import { sendQueue } from '@relay/client';
import { WINDOW_SAVE_DEADLINE_MS } from '@relay/shared';
import { useEffect } from 'react';
import { withinLimit } from '../lib/within-limit';
import type { Platform } from '../platform/Platform';
import { mailName } from './mail-name';
import { createRepeatedClose } from './repeated-close';
import { startSaving } from './save-attempt';
import { showFailure } from './toast-store';
import { versionOf } from './unsaved-text';
import type { DueWork, Versions } from './unsaved-work';

const CLOSING = 'inert';
const SAVE_LIMIT_MS = WINDOW_SAVE_DEADLINE_MS - 500;

const warningOf = (unsafe: readonly DueWork[]): string => {
  const names = unsafe.map(({ text }) => mailName(text.content.subject)).join(', ');
  return `Okno ostalo otvorené, lebo sa nepodarilo uložiť text do Konceptov ani do tohto počítača: ${names}. Skopíruj si ho, ďalšie zatvorenie ho zahodí.`;
};

export const useSaveOnWindowClose = ({
  subscribeToWindowClosing,
  recoveryCopies,
}: Pick<Platform, 'subscribeToWindowClosing' | 'recoveryCopies'>): void => {
  useEffect(() => {
    const warned: Versions = new Map();
    const repeated = createRepeatedClose();
    let closing = false;
    const accept = (accepting: boolean): void => {
      closing = !accepting;
      document.body.toggleAttribute(CLOSING, closing);
    };
    const saveOnUnload = (): void => {
      if (!closing) {
        startSaving(recoveryCopies);
      }
    };
    const saveBeforeClose = async (): Promise<boolean> => {
      const deliberate = repeated.isDeliberate();
      accept(false);
      sendQueue.pause();
      const attempt = startSaving(recoveryCopies);
      await withinLimit(
        Promise.all([attempt.finished, sendQueue.whenStartedSettle()]),
        SAVE_LIMIT_MS,
      );
      const unsafe = attempt.unsafe();
      const known = unsafe.every(({ work, text }) => warned.get(work) === versionOf(text));
      if (unsafe.length === 0 || (known && deliberate)) {
        return true;
      }
      unsafe.forEach(({ work, text }) => warned.set(work, versionOf(text)));
      attempt.abandon();
      accept(true);
      sendQueue.resume();
      showFailure(warningOf(unsafe));
      repeated.refused();
      return false;
    };
    window.addEventListener('beforeunload', saveOnUnload);
    const unsubscribe = subscribeToWindowClosing(saveBeforeClose);
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', saveOnUnload);
      accept(true);
    };
  }, [subscribeToWindowClosing, recoveryCopies]);
};
