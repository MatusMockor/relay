import { type RefObject, useEffect } from 'react';

const GAP = 8;

export const toastClearance = (
  view: Pick<DOMRect, 'bottom'>,
  toasts: Pick<DOMRect, 'top' | 'height'>,
): number => (toasts.height === 0 ? 0 : Math.max(0, Math.ceil(view.bottom - toasts.top) + GAP));

export const useToastClearance = (view: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    const element = view.current;
    const toasts = document.querySelector('.toasts');
    if (element === null || toasts === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      const clearance = toastClearance(
        element.getBoundingClientRect(),
        toasts.getBoundingClientRect(),
      );
      element.style.setProperty('--dw-toasts', `${String(clearance)}px`);
    });
    observer.observe(toasts);
    return () => {
      observer.disconnect();
    };
  }, [view]);
};
