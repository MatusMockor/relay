import { sendQueue } from '@relay/client';
import { WINDOW_SAVE_DEADLINE_MS } from '@relay/shared';
import { useEffect } from 'react';
import type { Platform } from '../platform/Platform';
import { mailName } from './mail-name';
import { startSaving } from './save-attempt';
import { showFailure } from './toast-store';
import { versionOf } from './unsaved-text';
import type { DueWork, Versions } from './unsaved-work';

const CLOSING = 'inert';
const SAVE_LIMIT_MS = WINDOW_SAVE_DEADLINE_MS - 500;

const withinLimit = async (work: Promise<unknown>): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, SAVE_LIMIT_MS);
  });
  await Promise.race([work, limit]);
  clearTimeout(timer);
};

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
      accept(false);
      sendQueue.pause();
      const attempt = startSaving(recoveryCopies);
      await withinLimit(Promise.all([attempt.finished, sendQueue.whenStartedSettle()]));
      const unsafe = attempt.unsafe();
      if (unsafe.every(({ work, text }) => warned.get(work) === versionOf(text))) {
        return true;
      }
      unsafe.forEach(({ work, text }) => warned.set(work, versionOf(text)));
      attempt.abandon();
      accept(true);
      sendQueue.resume();
      showFailure(warningOf(unsafe));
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
