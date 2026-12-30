import { useLayoutEffect, useRef } from 'react';

const SETTLE_MS = 1_000;

interface Reveal {
  readonly index: number;
  readonly at: number;
}

export const useSettledReveal = (
  index: number,
  reveal: (index: number) => void,
): ((index: number) => void) => {
  const latest = useRef(reveal);
  latest.current = reveal;
  const last = useRef<Reveal | null>(null);
  useLayoutEffect(() => {
    const { current } = last;
    if (current === null || index < 0 || current.index === index) {
      return;
    }
    if (performance.now() - current.at > SETTLE_MS) {
      last.current = null;
      return;
    }
    last.current = { ...current, index };
    latest.current(index);
  }, [index]);
  return (found) => {
    last.current = { index: found, at: performance.now() };
    reveal(found);
  };
};
