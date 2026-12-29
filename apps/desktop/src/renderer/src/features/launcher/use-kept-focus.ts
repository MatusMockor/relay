import { type RefObject, useEffect } from 'react';

export const useKeptFocus = (content: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    if (document.activeElement !== document.body) {
      return;
    }
    content.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
  });
};
