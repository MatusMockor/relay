import { type RefObject, useEffect } from 'react';

const isFocusLost = (): boolean =>
  document.activeElement === null || document.activeElement === document.body;

export const useFocusWhenLost = (
  place: RefObject<HTMLElement | null>,
  mark: string | null = null,
): void => {
  useEffect(() => {
    if (isFocusLost()) {
      place.current?.focus({ preventScroll: true });
    }
  }, [mark, place]);
};
