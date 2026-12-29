import { sendQueue } from '@relay/client';
import { useEffect, useRef } from 'react';
import type { Platform } from '../platform/Platform';
import { holdEditor, type SaveWork, saveUnsavedWork } from './unsaved-work';

export const useUnsavedWork = (save: SaveWork): void => {
  const current = useRef(save);
  current.current = save;
  useEffect(() => holdEditor(() => current.current()), []);
};

const saveOnUnload = (): void => {
  void saveUnsavedWork();
};

const saveBeforeClose = async (): Promise<void> => {
  sendQueue.pause();
  await Promise.all([saveUnsavedWork(), sendQueue.whenStartedSettle()]);
};

export const useSaveOnWindowClose = (
  platform: Pick<Platform, 'subscribeToWindowClosing'>,
): void => {
  useEffect(() => {
    window.addEventListener('beforeunload', saveOnUnload);
    const unsubscribe = platform.subscribeToWindowClosing(saveBeforeClose);
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', saveOnUnload);
    };
  }, [platform]);
};
