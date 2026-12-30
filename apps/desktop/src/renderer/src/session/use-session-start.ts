import { useEffect } from 'react';
import { selectFolder } from '../features/mail/navigation';
import { NEXT } from '../state/folders';
import { useSessionStore } from './session-store';

export const useSessionStart = (): void => {
  useEffect(
    () =>
      useSessionStore.subscribe(({ services }, previous) => {
        if (previous.services === null || previous.services === services) {
          return;
        }
        selectFolder(NEXT);
      }),
    [],
  );
};
