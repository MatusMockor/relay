import { type RefObject, useLayoutEffect, useRef } from 'react';

const HEIGHT = '--toast-h';

export const useToastHeight = (): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = ref.current;
    if (card === null) {
      return undefined;
    }
    const { style } = document.documentElement;
    const share = (): void => {
      style.setProperty(HEIGHT, `${String(card.offsetHeight)}px`);
    };
    share();
    const observer = 'ResizeObserver' in window ? new ResizeObserver(share) : null;
    observer?.observe(card);
    return () => {
      observer?.disconnect();
      style.removeProperty(HEIGHT);
    };
  }, []);
  return ref;
};
