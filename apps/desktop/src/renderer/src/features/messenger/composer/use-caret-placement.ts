import { type RefObject, useLayoutEffect, useRef } from 'react';

export const useCaretPlacement = (
  area: RefObject<HTMLTextAreaElement | null>,
  text: string,
): ((caret: number) => void) => {
  const pending = useRef<number | null>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (element === null || pending.current === null) {
      return;
    }
    element.focus();
    element.setSelectionRange(pending.current, pending.current);
    pending.current = null;
  }, [area, text]);
  return (caret) => {
    pending.current = caret;
  };
};
