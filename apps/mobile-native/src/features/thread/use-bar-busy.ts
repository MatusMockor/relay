import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

export interface BarBusy {
  readonly busy: boolean;
  readonly runOnce: (run: () => void) => void;
}

export const useBarBusy = (): BarBusy => {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  useFocusEffect(
    useCallback(() => {
      running.current = false;
      setBusy(false);
    }, []),
  );
  const runOnce = (run: () => void): void => {
    if (running.current) {
      return;
    }
    running.current = true;
    setBusy(true);
    run();
  };
  return { busy, runOnce };
};
