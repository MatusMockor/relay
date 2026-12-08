import { useMemo, useRef } from 'react';

const TAP_PAUSE_MS = 350;

export interface TapPause {
  readonly pause: () => void;
  readonly paused: () => boolean;
}

export const useTapPause = (now: () => Date): TapPause => {
  const until = useRef(0);
  return useMemo(
    () => ({
      pause: () => {
        until.current = now().getTime() + TAP_PAUSE_MS;
      },
      paused: () => now().getTime() < until.current,
    }),
    [now],
  );
};
