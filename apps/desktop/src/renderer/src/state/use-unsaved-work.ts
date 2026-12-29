import { useEffect, useRef } from 'react';
import { holdUnsavedWork, type SaveWork, saveUnsavedWork } from './unsaved-work';

export const useUnsavedWork = (save: SaveWork): void => {
  const current = useRef(save);
  current.current = save;
  useEffect(() => holdUnsavedWork(() => current.current()), []);
};

export const useSaveOnWindowClose = (): void => {
  useEffect(() => {
    window.addEventListener('beforeunload', saveUnsavedWork);
    return () => {
      window.removeEventListener('beforeunload', saveUnsavedWork);
    };
  }, []);
};
