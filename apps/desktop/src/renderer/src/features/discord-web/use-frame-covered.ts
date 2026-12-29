import { openLayerCount, subscribeToLayers } from '@relay/ui';
import { useSyncExternalStore } from 'react';

const RESIZING_CLASS = 'rz-drag';

const subscribe = (listener: () => void): (() => void) => {
  const stopLayers = subscribeToLayers(listener);
  const observer = new MutationObserver(listener);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  return () => {
    stopLayers();
    observer.disconnect();
  };
};

const isCovered = (): boolean =>
  openLayerCount() > 0 || document.body.classList.contains(RESIZING_CLASS);

export const useFrameCovered = (): boolean => useSyncExternalStore(subscribe, isCovered);
