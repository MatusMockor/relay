import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

export interface BarBusy {
  readonly busy: boolean;
  readonly runOnce: (run: () => boolean) => void;
}

export const useBarBusy = (): BarBusy => {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const release = useCallback(() => {
    running.current = false;
    setBusy(false);
  }, []);
  useFocusEffect(release);
  const runOnce = (run: () => boolean): void => {
    if (running.current) {
      return;
    }
    running.current = true;
    setBusy(true);
    if (run()) {
      return;
    }
    release();
  };
  return { busy, runOnce };
};
