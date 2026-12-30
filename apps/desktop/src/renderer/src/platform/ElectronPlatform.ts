import {
  DEFAULT_DEVICE_SETTINGS,
  MenuCommandSchema,
  PreviewKeyEventSchema,
  type RelayBridge,
  TrackpadScrollEventSchema,
  WindowClosingSchema,
} from '@relay/shared';
import { IS_MAC } from '../lib/platform-keys';
import { MainProcessSession } from '../data/remote/MainProcessSession';
import { createElectronAttachmentOpener } from './electron-attachment-opener';
import type { Platform } from './Platform';
import { fitNotification } from './fit-notification';
import { saveBlobAs } from './save-file';
import { createElectronRecoveryCopies } from './electron-recovery-copies';
import { unwrapIpc } from './unwrap-ipc';
import { NotificationOpenFeed } from './notification-open-feed';

export const createElectronPlatform = (bridge: RelayBridge): Platform => {
  const notificationOpens = new NotificationOpenFeed(bridge);
  return {
    kind: 'electron',
    bridge,
    appInfo: () => unwrapIpc(bridge.invoke('app.getInfo')),
    deviceSettings: () =>
      unwrapIpc(bridge.invoke('settings.device.get')).catch(() => DEFAULT_DEVICE_SETTINGS),
    updateDeviceSettings: (patch) => unwrapIpc(bridge.invoke('settings.device.set', patch)),
    serverSession: (serverUrl, hooks) => new MainProcessSession(bridge, serverUrl, hooks),
    detectLocalRunners: () => unwrapIpc(bridge.invoke('ai.detectRunners')).catch(() => []),
    listLocalModels: () => unwrapIpc(bridge.invoke('ai.listModels')),
    refreshLocalModels: () => unwrapIpc(bridge.invoke('ai.refreshModels')),
    openExternal: (url) => {
      window.open(url, '_blank', 'noopener');
    },
    saveFile: saveBlobAs,
    attachmentOpener: createElectronAttachmentOpener(bridge, IS_MAC),
    authorizeGoogle: (input) => unwrapIpc(bridge.invoke('oauth.google.authorize', input)),
    authorizeGoogleCalendar: (input) =>
      unwrapIpc(bridge.invoke('oauth.google.authorizeCalendar', input)),
    cancelGoogleAuthorization: async () => {
      await unwrapIpc(bridge.invoke('oauth.google.cancel'));
    },
    subscribeToUpdates: (listener) =>
      bridge.subscribe('app.update.events', { onEvent: listener, onError: () => undefined }),
    checkForUpdates: async () => {
      await unwrapIpc(bridge.invoke('app.update.check'));
    },
    installUpdate: async () => {
      await unwrapIpc(bridge.invoke('app.update.install'));
    },
    subscribeToNotificationOpens: (listener) => notificationOpens.subscribe(listener),
    subscribeToMenuCommands: (listener) =>
      bridge.subscribe('app.menu.command', {
        onEvent: (event) => {
          const parsed = MenuCommandSchema.safeParse(event);
          if (!parsed.success) {
            return;
          }
          listener(parsed.data);
        },
        onError: () => undefined,
      }),
    reportTray: (report) => {
      void bridge.invoke('app.tray.report', report);
    },
    showNotification: async (notification) => {
      await unwrapIpc(bridge.invoke('app.notification.show', fitNotification(notification)));
    },
    subscribeToFullScreen: (listener) =>
      bridge.subscribe('app.window.fullScreen', {
        onEvent: (status) => {
          listener(status.fullScreen);
        },
        onError: () => undefined,
      }),
    subscribeToTrackpadScroll: (listener) =>
      bridge.subscribe('app.window.trackpadScroll', {
        onEvent: (event) => {
          const parsed = TrackpadScrollEventSchema.safeParse(event);
          if (!parsed.success) {
            return;
          }
          listener(parsed.data.phase);
        },
        onError: () => undefined,
      }),
    subscribeToPreviewKeys: (listener) =>
      bridge.subscribe('app.window.previewKey', {
        onEvent: (event) => {
          const parsed = PreviewKeyEventSchema.safeParse(event);
          if (!parsed.success) {
            return;
          }
          listener(parsed.data.key);
        },
        onError: () => undefined,
      }),
    subscribeToWindowClosing: (save) =>
      bridge.subscribe('app.window.closing', {
        onEvent: (event) => {
          const parsed = WindowClosingSchema.safeParse(event);
          if (!parsed.success) {
            return;
          }
          const answer = (canClose: boolean) => {
            void bridge.invoke(canClose ? 'app.window.saved' : 'app.window.stay', parsed.data);
          };
          void save().then(answer, () => {
            answer(true);
          });
        },
        onError: () => undefined,
      }),
    recoveryCopies: createElectronRecoveryCopies(bridge),
    showContextMenu: (request) =>
      unwrapIpc(bridge.invoke('app.contextMenu.show', request)).then(
        (result) => result.id,
        () => null,
      ),
  };
};

export const createPlatform = (bridge: RelayBridge | null, browser: () => Platform): Platform =>
  bridge === null ? browser() : createElectronPlatform(bridge);
