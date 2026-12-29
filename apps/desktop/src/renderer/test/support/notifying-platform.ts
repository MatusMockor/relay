import type { DeviceSettings, NotificationOpened, ThreadId } from '@relay/shared';
import { act } from '@testing-library/react';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import type { Platform } from '../../src/platform/Platform';
import { storageWith } from './render-app';

export const notifyingPlatform = (settings: Partial<DeviceSettings> = {}) => {
  const listeners = new Set<(target: NotificationOpened) => void>();
  const platform: Platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local', ...settings })),
    subscribeToNotificationOpens: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const open = (target: NotificationOpened) => {
    act(() => {
      listeners.forEach((listener) => {
        listener(target);
      });
    });
  };
  const click = (threadId: ThreadId) => {
    open({ threadId });
  };
  return { platform, click, open };
};
