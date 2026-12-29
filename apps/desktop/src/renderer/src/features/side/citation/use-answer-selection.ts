import { type RefObject, useCallback, useEffect, useState } from 'react';
import { citationOfRange } from './answer-range';
import type { AnswerCitation } from './citation';
import { type ToolbarPosition, toolbarPosition } from './toolbar-position';

export interface AnswerSelection {
  readonly citation: AnswerCitation;
  readonly position: ToolbarPosition | null;
}

const readSelection = (log: HTMLElement | null): AnswerSelection | null => {
  const selection = document.getSelection();
  if (log === null || selection === null || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const citation = citationOfRange(log, range);
  if (citation === null) {
    return null;
  }
  const pane = log.parentElement ?? log;
  return {
    citation,
    position: toolbarPosition(
      range.getBoundingClientRect(),
      log.getBoundingClientRect(),
      pane.getBoundingClientRect(),
    ),
  };
};

export const useAnswerSelection = (log: RefObject<HTMLElement | null>) => {
  const [selected, setSelected] = useState<AnswerSelection | null>(null);
  const dismiss = useCallback(() => {
    setSelected(null);
  }, []);
  useEffect(() => {
    const element = log.current;
    const drag = { active: false };
    const read = () => {
      if (!drag.active) {
        setSelected(readSelection(element));
      }
    };
    const reposition = () => {
      setSelected((current) => (current === null ? null : readSelection(element)));
    };
    const press = () => {
      drag.active = true;
      setSelected(null);
    };
    const release = () => {
      if (drag.active) {
        drag.active = false;
        read();
      }
    };
    document.addEventListener('selectionchange', read);
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);
    window.addEventListener('resize', reposition);
    element?.addEventListener('pointerdown', press);
    element?.addEventListener('scroll', reposition);
    return () => {
      document.removeEventListener('selectionchange', read);
      document.removeEventListener('pointerup', release);
      document.removeEventListener('pointercancel', release);
      window.removeEventListener('resize', reposition);
      element?.removeEventListener('pointerdown', press);
      element?.removeEventListener('scroll', reposition);
    };
  }, [log]);
  return { selected, dismiss };
};
