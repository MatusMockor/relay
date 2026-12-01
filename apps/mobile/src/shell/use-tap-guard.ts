import { type MouseEvent, useLayoutEffect, useRef } from 'react';

const GUARD_MS = 350;

export const useTapGuard = (covered: boolean): ((event: MouseEvent) => void) => {
  const guardedUntil = useRef(0);
  useLayoutEffect(() => {
    if (!covered) {
      return undefined;
    }
    return () => {
      guardedUntil.current = performance.now() + GUARD_MS;
    };
  }, [covered]);
  return (event) => {
    if (event.detail === 0 || performance.now() >= guardedUntil.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
};
