import type { ToastList } from '@relay/client/mobile';
import { type RefObject, useLayoutEffect, useRef } from 'react';

const HEIGHT = '--toast-h';

export const useToastHeight = (toasts: ToastList): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const region = ref.current;
    if (region === null || toasts.length === 0) {
      return undefined;
    }
    const { style } = document.documentElement;
    const share = (): void => {
      style.setProperty(HEIGHT, `${String(region.offsetHeight)}px`);
    };
    share();
    const observer = 'ResizeObserver' in window ? new ResizeObserver(share) : null;
    observer?.observe(region);
    return () => {
      observer?.disconnect();
      style.removeProperty(HEIGHT);
    };
  }, [toasts]);
  return ref;
};
