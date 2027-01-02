import type { ChatClient, MailClient } from '@relay/client';
import { createDemoChatClient, createDemoMailClient } from '@relay/client/demo';
import { DEFAULT_DEVICE_SETTINGS, type DeviceSettings } from '@relay/shared';
import { resetPresses } from '../../src/features/agent-work/press/press-clock';
import { resetLayers } from '@relay/ui';
import { QueryClient } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { App } from '../../src/App';
import {
  createBrowserPlatform,
  DEVICE_SETTINGS_KEY,
  type KeyValueStorage,
} from '../../src/platform/BrowserPlatform';
import type { Platform } from '../../src/platform/Platform';
import {
  openContextMenu,
  resetContextMenu,
} from '../../src/features/context-menu/context-menu-store';
import { setFolderEdit } from '../../src/features/folders/edit/folder-edit-store';
import { forgetOffsets } from '../../src/features/list/scroll-memory';
import { resetHistoryPresses } from '../../src/features/history/history-press-gate';
import { resetTrackpadSwipe } from '../../src/features/shell/trackpad-swipe';
import { closeLauncher } from '../../src/features/launcher/launcher-store';
import { resetChat } from '../../src/features/side/chat-store';
import { INITIAL_SESSION, useSessionStore } from '../../src/session/session-store';
import { SessionController } from '../../src/session/SessionController';
import { resetPriorityWrites } from '../../src/features/tasks/priority-write';
import { resetToasts } from '../../src/state/toast-store';
import { forgetUnsavedWork } from '../../src/state/unsaved-work';
import { DEFAULT_LIST_VIEWPORT, setListViewport } from './list-geometry';
import type { ThemeController } from '../../src/theme/theme-controller';
import { type Folder, INBOX, NEXT, sameFolder } from '../../src/state/folders';
import { INITIAL_UI, useUiStore } from '../../src/state/ui-store';

export const memoryStorage = (
  initial: Record<string, string> = {},
): KeyValueStorage & { readonly data: Map<string, string> } => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
};

export const storageWith = (settings: Partial<DeviceSettings>) =>
  memoryStorage({
    [DEVICE_SETTINGS_KEY]: JSON.stringify({ ...DEFAULT_DEVICE_SETTINGS, ...settings }),
  });

export const resetMemoryStores = (): void => {
  cleanup();
  forgetUnsavedWork();
  resetLayers();
  resetPresses();
  resetHistoryPresses();
  resetTrackpadSwipe();
  useSessionStore.setState(INITIAL_SESSION);
  useUiStore.setState({ ...INITIAL_UI, folder: INBOX });
  resetChat();
  resetToasts();
  resetPriorityWrites();
  setFolderEdit(null);
  resetContextMenu();
  closeLauncher();
  forgetOffsets();
  setListViewport(DEFAULT_LIST_VIEWPORT);
};

export const resetStores = (): void => {
  resetMemoryStores();
  window.localStorage.clear();
};

export const testQueryClient = (): QueryClient =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

export interface RenderedApp {
  readonly platform: Platform;
  readonly session: SessionController;
}

const startAt = (folder: Folder | undefined): void => {
  const { folder: current, leftUser } = useUiStore.getState();
  useUiStore.setState({
    folder: folder ?? (sameFolder(current, NEXT) ? INBOX : current),
    leftUser: leftUser ?? false,
  });
};

export const renderApp = (
  options: {
    readonly folder?: Folder;
    readonly storage?: KeyValueStorage;
    readonly demo?: () => MailClient;
    readonly demoChat?: () => ChatClient;
    readonly platform?: Platform;
    readonly queryClient?: QueryClient;
    readonly now?: () => Date;
    readonly theme?: ThemeController;
    readonly undoSendMs?: number;
  } = {},
): RenderedApp => {
  startAt(options.folder);
  const platform =
    options.platform ??
    createBrowserPlatform(options.storage ?? storageWith({ mode: 'local' }), openContextMenu);
  const session = new SessionController(platform, useSessionStore, {
    demo: options.demo ?? (() => createDemoMailClient({ aiStepMs: 0 })),
    demoChat: options.demoChat ?? (() => createDemoChatClient()),
  });
  render(
    <App
      platform={platform}
      session={session}
      undoSendMs={options.undoSendMs ?? 40}
      now={options.now}
      createQueryClient={() => options.queryClient ?? testQueryClient()}
      {...(options.theme === undefined ? {} : { theme: options.theme })}
    />,
  );
  return { platform, session };
};
