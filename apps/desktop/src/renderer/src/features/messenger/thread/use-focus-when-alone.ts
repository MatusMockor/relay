import { hasOpenLayer } from '@relay/ui';
import { type RefObject, useEffect } from 'react';

export const useFocusWhenAlone = (pane: RefObject<HTMLElement | null>, alone: boolean): void => {
  useEffect(() => {
    const element = pane.current;
    if (!alone || element === null || hasOpenLayer() || element.contains(document.activeElement)) {
      return;
    }
    element.focus();
  }, [pane, alone]);
};
