import type { AgentOverview } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { noteLook } from './last-check-store';

const LOOK_STEP_MS = 5_000;
const SIGNS_OF_OWNER = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus'] as const;

export const useNoteLooks = (overview: AgentOverview): void => {
  const { now } = useAppContext();
  const latest = useRef(overview);
  latest.current = overview;
  useEffect(() => {
    let notedAt = -Infinity;
    const note = (): void => {
      const at = now?.() ?? new Date();
      if (document.visibilityState !== 'visible' || at.getTime() - notedAt < LOOK_STEP_MS) {
        return;
      }
      notedAt = at.getTime();
      noteLook(latest.current, at);
    };
    note();
    SIGNS_OF_OWNER.forEach((sign) => {
      window.addEventListener(sign, note, { passive: true });
    });
    return () => {
      SIGNS_OF_OWNER.forEach((sign) => {
        window.removeEventListener(sign, note);
      });
    };
  }, [now]);
};
