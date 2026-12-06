import type { ToastList } from '@relay/client/mobile';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import { spokenToastOf } from './toast-speech';

export const useAnnounceToasts = (toasts: ToastList): void => {
  const announced = useRef<ReadonlySet<number>>(new Set());
  useEffect(() => {
    const fresh = toasts.filter(({ id }) => !announced.current.has(id));
    announced.current = new Set(toasts.map(({ id }) => id));
    if (fresh.length === 0) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(fresh.map(spokenToastOf).join(' '));
  }, [toasts]);
};
