import { sendQueue } from '@relay/client';
import { useEffect, useRef } from 'react';
import type { Platform } from '../platform/Platform';
import { holdEditor, saveUnsavedWork, type UnsavedWork } from './unsaved-work';

const CLOSING = 'inert';

export const useUnsavedWork = (work: Omit<UnsavedWork, 'id'>): void => {
  const current = useRef(work);
  current.current = work;
  useEffect(
    () =>
      holdEditor({
        id: crypto.randomUUID(),
        text: () => current.current.text(),
        save: (text) => current.current.save(text),
      }),
    [],
  );
};

export const useSaveOnWindowClose = ({
  subscribeToWindowClosing,
  recoveryCopies,
}: Pick<Platform, 'subscribeToWindowClosing' | 'recoveryCopies'>): void => {
  useEffect(() => {
    const saveOnUnload = (): void => {
      void saveUnsavedWork(recoveryCopies);
    };
    const saveBeforeClose = async (): Promise<void> => {
      document.body.toggleAttribute(CLOSING, true);
      sendQueue.pause();
      await Promise.all([saveUnsavedWork(recoveryCopies), sendQueue.whenStartedSettle()]);
    };
    window.addEventListener('beforeunload', saveOnUnload);
    const unsubscribe = subscribeToWindowClosing(saveBeforeClose);
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', saveOnUnload);
      document.body.removeAttribute(CLOSING);
    };
  }, [subscribeToWindowClosing, recoveryCopies]);
};
