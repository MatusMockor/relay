import { type RefObject, useEffect } from 'react';

export const useOpeningFocus = (
  layer: RefObject<HTMLElement | null>,
  heading: RefObject<HTMLElement | null>,
  ready: boolean,
): void => {
  useEffect(() => {
    const surface = layer.current;
    if (surface === null || surface.hasAttribute('inert')) {
      return;
    }
    const active = document.activeElement;
    if (active !== surface && surface.contains(active)) {
      return;
    }
    (heading.current ?? surface).focus({ preventScroll: true });
  }, [layer, heading, ready]);
};
