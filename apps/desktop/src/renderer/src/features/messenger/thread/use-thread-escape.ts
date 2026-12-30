import { hasOpenLayer } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';

const focusedElement = (): HTMLElement | null =>
  document.activeElement instanceof HTMLElement ? document.activeElement : null;

export const useThreadEscape = (onClose: () => void): void => {
  const [opener] = useState(focusedElement);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || hasOpenLayer()) {
        return;
      }
      event.preventDefault();
      close.current();
    };
    document.body.addEventListener('keydown', onKey);
    return () => {
      document.body.removeEventListener('keydown', onKey);
    };
  }, []);
  useEffect(
    () => () => {
      if (document.activeElement !== document.body || opener?.isConnected !== true) {
        return;
      }
      opener.focus();
    },
    [opener],
  );
};
