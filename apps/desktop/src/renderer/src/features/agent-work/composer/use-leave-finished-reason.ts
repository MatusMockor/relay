import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { WorkNote } from './work-drafts';

export const useLeaveFinishedReason = (
  area: RefObject<HTMLTextAreaElement | null>,
  note: WorkNote | null,
): void => {
  const known = useRef(note);
  useLayoutEffect(() => {
    const before = known.current;
    known.current = note;
    if (before !== null && note === null && document.activeElement === area.current) {
      area.current?.closest<HTMLElement>('.aw-conv')?.focus({ preventScroll: true });
    }
  }, [area, note]);
};
