import { type MouseEvent, useCallback, useLayoutEffect, useRef } from 'react';

const GUARD_MS = 350;

export interface TapPause {
  readonly pauseTaps: () => void;
  readonly guardTap: (event: MouseEvent) => void;
}

export const useTapPause = (): TapPause => {
  const guardedUntil = useRef(0);
  const pauseTaps = useCallback(() => {
    guardedUntil.current = performance.now() + GUARD_MS;
  }, []);
  const guardTap = useCallback((event: MouseEvent) => {
    if (event.detail === 0 || performance.now() >= guardedUntil.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }, []);
  return { pauseTaps, guardTap };
};

export const useTapGuard = (covered: boolean): TapPause['guardTap'] => {
  const { pauseTaps, guardTap } = useTapPause();
  useLayoutEffect(() => (covered ? pauseTaps : undefined), [covered, pauseTaps]);
  return guardTap;
};
