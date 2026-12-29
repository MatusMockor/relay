import { hasOpenLayer, subscribeToLayers } from '@relay/ui';
import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void): (() => void) => {
  const stopLayers = subscribeToLayers(listener);
  document.addEventListener('visibilitychange', listener);
  window.addEventListener('focus', listener);
  window.addEventListener('blur', listener);
  return () => {
    stopLayers();
    document.removeEventListener('visibilitychange', listener);
    window.removeEventListener('focus', listener);
    window.removeEventListener('blur', listener);
  };
};

const isActive = (): boolean =>
  document.visibilityState === 'visible' && document.hasFocus() && !hasOpenLayer();

export const useWindowActive = (): boolean => useSyncExternalStore(subscribe, isActive);
