import { type KeyboardEvent, type RefObject, useEffect, useState } from 'react';

const STOPS = 'input, button[tabindex="0"]';

export const usePickerFocus = (input: RefObject<HTMLInputElement | null>): void => {
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  useEffect(() => {
    input.current?.focus();
    return () => {
      if (document.activeElement !== document.body || opener?.isConnected !== true) {
        return;
      }
      opener.focus();
    };
  }, [input, opener]);
};

export const cycleTabStops = (event: KeyboardEvent<HTMLElement>): void => {
  if (event.key !== 'Tab') {
    return;
  }
  event.preventDefault();
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(STOPS)];
  const current = stops.findIndex((stop) => stop === document.activeElement);
  const step = event.shiftKey ? -1 : 1;
  stops[(Math.max(current, 0) + step + stops.length) % stops.length]?.focus();
};
