import { useEffect, useState } from 'react';
import { currentControl } from './pressed-control';

export const useReturnToOpener = (): void => {
  const [opener] = useState(currentControl);
  useEffect(
    () => () => {
      if (opener?.isConnected !== true || document.activeElement !== document.body) {
        return;
      }
      opener.focus({ preventScroll: true });
    },
    [opener],
  );
};
