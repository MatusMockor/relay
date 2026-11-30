import { type RefObject, useLayoutEffect, useRef } from 'react';

const surfaces: HTMLElement[] = [];

const refreshInert = (): void => {
  surfaces.forEach((surface, index) => {
    surface.toggleAttribute('inert', index < surfaces.length - 1);
  });
};

export const useModalSurface = (): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const surface = ref.current;
    if (surface === null) {
      return undefined;
    }
    surfaces.push(surface);
    refreshInert();
    return () => {
      surfaces.splice(surfaces.indexOf(surface), 1);
      refreshInert();
    };
  }, []);
  return ref;
};
