import { type RefObject, useEffect } from 'react';
import { revealField } from './reveal-field';

export const useFocusedFieldVisible = (ref: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    const area = ref.current;
    if (area === null || !('ResizeObserver' in window)) {
      return undefined;
    }
    let height = area.clientHeight;
    const observer = new ResizeObserver(() => {
      const shrunk = area.clientHeight < height;
      const focused = document.activeElement;
      height = area.clientHeight;
      if (!shrunk || !(focused instanceof HTMLElement) || !area.contains(focused)) {
        return;
      }
      revealField(focused, area);
    });
    observer.observe(area);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
};
