// @vitest-environment jsdom
import './support/node-abort-globals';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoMailClientOptions,
} from '@relay/client/demo';
import { sendQueue } from '@relay/client';
import { systemTimers } from '@relay/local-runtime';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { type CloseEvent, WindowCloseGuard } from '../../src/main/window/window-close-guard';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { createBrowserPlatform } from '../../src/renderer/src/platform/BrowserPlatform';
import { createElectronPlatform } from '../../src/renderer/src/platform/ElectronPlatform';
import { gate, openThreadBySubject, press } from '../../src/renderer/test/features-support';
import { openComposer, UNDO_WINDOW_MS } from '../../src/renderer/test/support/composer';
import { renderApp, resetStores, storageWith } from '../../src/renderer/test/support/render-app';
import { InMemoryIpc } from '../main/in-memory-ipc';

const appMetadata = {
  name: 'Relay',
  version: '0.1.40',
  isPackaged: true,
  platform: 'linux',
  electronVersion: '45.3.2',
};
const DEADLINE_MS = 5_000;

let streams = 0;

const startDesktop = async (
  options: Pick<DemoMailClientOptions, 'outbox' | 'draftWrites'>,
  deadlineMs = DEADLINE_MS,
) => {
  const state = buildDemoState(new Date());
  const listeners: ((event: CloseEvent) => void)[] = [];
  let open = true;
  const window = {
    isDestroyed: () => !open,
    on: (_event: 'close', listener: (event: CloseEvent) => void) => listeners.push(listener),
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
    new InMemoryIpc(composeIpc({ app: appMetadata, closeGuard })),
    () => {
      streams += 1;
      return `closing-${String(streams)}`;
    },
  );
  const desktop = createElectronPlatform(bridge);
  renderApp({
    platform: {
      ...createBrowserPlatform(storageWith({ mode: 'local' })),
      subscribeToWindowClosing: (save) => desktop.subscribeToWindowClosing(save),
    },
    demo: () => createDemoMailClient({ state, aiStepMs: 0, ...options }),
    undoSendMs: UNDO_WINDOW_MS,
  });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  await waitFor(() => {
    expect(closeGuard.requests.listenerCount).toBe(1);
  });
  return { state, window, isOpen: () => open };
};

const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const writeMessage = (text: string): HTMLElement => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), 'Zmluva');
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  change(body, text);
  return body;
};

describe('closing the window over IPC', () => {
  beforeEach(resetStores);
  afterEach(() => {
    sendQueue.resume();
    resetStores();
  });

  it('waits for a slow save of a new message', async () => {
    const saving = gate();
    const { state, window, isOpen } = await startDesktop({ draftWrites: () => saving.wait() });
    writeMessage('Rozpísaný mail');
    window.close();
    window.close();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(isOpen()).toBe(true);

    saving.open();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.filter(({ body }) => body === 'Rozpísaný mail')).toHaveLength(1);
  });

  it('waits for a slow save of a reply', async () => {
    const saving = gate();
    const { state, window, isOpen } = await startDesktop({ draftWrites: () => saving.wait() });
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Rozpísaná odpoveď');
    window.close();
    saving.open();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.map(({ body }) => body)).toContain('Rozpísaná odpoveď');
  });

  it('keeps a mail in its undo window as a draft and does not send it', async () => {
    const sent: string[] = [];
    const { state, window, isOpen } = await startDesktop({
      outbox: () => {
        sent.push('mail');
        return Promise.resolve();
      },
    });
    press('Enter', { ctrlKey: true }, writeMessage('Čaká na odoslanie'));
    window.close();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.map(({ body }) => body)).toContain('Čaká na odoslanie');
    expect(sent).toEqual([]);
  });

  it('closes after the deadline when saving never ends', async () => {
    const { window, isOpen } = await startDesktop({ draftWrites: () => gate().wait() }, 100);
    writeMessage('Rozpísaný mail');
    window.close();
    expect(isOpen()).toBe(true);
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
  });
});
