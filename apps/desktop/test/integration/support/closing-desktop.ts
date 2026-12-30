import {
  createDemoMailClient,
  type DemoMailClientOptions,
  type DemoState,
} from '@relay/client/demo';
import { sendQueue } from '@relay/client';
import { systemTimers } from '@relay/local-runtime';
import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import type { RecoveryCopyRepository } from '../../../src/main/recovery/recovery-copy-repository';
import { WindowRecoveryCopies } from '../../../src/main/recovery/window-recovery-copies';
import { type CloseEvent, WindowCloseGuard } from '../../../src/main/window/window-close-guard';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { createBrowserPlatform } from '../../../src/renderer/src/platform/BrowserPlatform';
import { createElectronPlatform } from '../../../src/renderer/src/platform/ElectronPlatform';
import type { Folder } from '../../../src/renderer/src/state/folders';
import { openComposer, UNDO_WINDOW_MS } from '../../../src/renderer/test/support/composer';
import {
  renderApp,
  resetMemoryStores,
  storageWith,
} from '../../../src/renderer/test/support/render-app';
import { InMemoryIpc } from '../../main/in-memory-ipc';

const appMetadata = {
  name: 'Relay',
  version: '0.1.40',
  isPackaged: true,
  platform: 'linux',
  electronVersion: '45.3.2',
};
const DEADLINE_MS = 5_000;
const OWNER_ID = '1';

let streams = 0;

export interface ClosingDesktopOptions
  extends Pick<
    DemoMailClientOptions,
    'outbox' | 'draftWrites' | 'draftReads' | 'sentLookups' | 'accountReads'
  > {
  readonly state: DemoState;
  readonly recoveryCopies?: RecoveryCopyRepository;
  readonly deadlineMs?: number;
  readonly queryClient?: QueryClient;
  readonly folder?: Folder;
}

export const startDesktop = async ({
  state,
  recoveryCopies,
  deadlineMs = DEADLINE_MS,
  queryClient,
  folder,
  ...options
}: ClosingDesktopOptions) => {
  sendQueue.resume();
  resetMemoryStores();
  const listeners: ((event: CloseEvent) => void)[] = [];
  let open = true;
  const window = {
    webContents: { id: 1 },
    isDestroyed: () => !open,
    on: (event: 'close' | 'closed', listener: (event: CloseEvent) => void) => {
      if (event === 'close') {
        listeners.push(listener);
      }
    },
    close: () => {
      const preventDefault = vi.fn();
      listeners.forEach((listener) => {
        listener({ preventDefault });
      });
      open = preventDefault.mock.calls.length > 0;
    },
  };
  const closeGuard = new WindowCloseGuard({
    timers: systemTimers,
    deadlineMs,
    quit: () => undefined,
    onTimeout: () => undefined,
  });
  closeGuard.watch(window);
  const bridge = createRelayBridge(
    new InMemoryIpc(
      composeIpc({
        app: appMetadata,
        closeGuard,
        recoveryCopies: recoveryCopies && new WindowRecoveryCopies(recoveryCopies),
      }),
      OWNER_ID,
    ),
    () => {
      streams += 1;
      return `closing-${String(streams)}`;
    },
  );
  const desktop = createElectronPlatform(bridge);
  const browser = createBrowserPlatform(storageWith({ mode: 'local' }));
  const { session } = renderApp({
    platform: {
      ...browser,
      subscribeToWindowClosing: (save) => desktop.subscribeToWindowClosing(save),
      recoveryCopies:
        recoveryCopies === undefined ? browser.recoveryCopies : desktop.recoveryCopies,
    },
    demo: () => createDemoMailClient({ state, aiStepMs: 0, ...options }),
    queryClient,
    folder,
    undoSendMs: UNDO_WINDOW_MS,
  });
  if (folder === undefined) {
    await screen.findByRole('listbox', { name: 'Konverzácie' });
  }
  await waitFor(() => {
    expect(closeGuard.requestsOf(OWNER_ID).listenerCount).toBe(1);
  });
  const isOpen = () => open;
  const close = async () => {
    window.close();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
  };
  return { state, window, isOpen, close, session };
};

export const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

export const writeMessage = (text: string, subject = 'Zmluva'): HTMLElement => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), subject);
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  change(body, text);
  return body;
};
