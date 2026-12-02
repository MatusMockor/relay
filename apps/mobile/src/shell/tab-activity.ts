import { createContext, useContext, useLayoutEffect } from 'react';

const TabActivity = createContext(true);

export const TabActivityProvider = TabActivity.Provider;

export const useCloseWithTab = (onClose: () => void): void => {
  const active = useContext(TabActivity);
  useLayoutEffect(() => {
    if (active) {
      return;
    }
    onClose();
  }, [active, onClose]);
};
