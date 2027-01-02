import { type RefObject, useLayoutEffect } from 'react';

export const useStartShortcut = (
  shortcut: RefObject<(() => void) | null>,
  start: () => void,
): void => {
  useLayoutEffect(() => {
    shortcut.current = start;
    return () => {
      shortcut.current = null;
    };
  });
};
