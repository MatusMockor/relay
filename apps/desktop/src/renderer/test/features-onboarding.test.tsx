// @vitest-environment jsdom
import { createDemoChatClient } from '@relay/client/demo';
import type { DeviceSettings } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBrowserPlatform } from '../src/platform/BrowserPlatform';
import type { Platform } from '../src/platform/Platform';
import { useSessionStore } from '../src/session/session-store';
import { NEXT } from '../src/state/folders';
import { demoClient, gate, settle } from './features-support';
import { startContractServer } from './support/contract-server';
import { memoryStorage, renderApp, resetStores, storageWith } from './support/render-app';

describe('welcome step', () => {
  beforeEach(() => {
    resetStores();
  });
  afterEach(() => {
    resetStores();
  });

  it('ignores the server option while continuing without an account', async () => {
    const base = createBrowserPlatform(memoryStorage());
    const held = gate();
    const platform: Platform = {
      ...base,
      updateDeviceSettings: async (patch: Partial<DeviceSettings>) => {
        if (patch.mode === 'local') {
          await held.wait();
        }
        return base.updateDeviceSettings(patch);
      },
    };
    renderApp({ platform });
    const offline = await screen.findByRole('button', { name: /Pokračovať bez účtu/ });
    act(() => {
      fireEvent.click(offline);
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Pripojiť k serveru/ }));
    });
    expect(useSessionStore.getState().step).toBe('welcome');
    held.open();
    await settle();
    expect(useSessionStore.getState().phase).not.toBe('onboarding');
  });

  it('leads from the local mode to the sources page without asking for mail', async () => {
    renderApp({
      folder: NEXT,
      storage: memoryStorage(),
      demo: () => ({ ...demoClient(), listAccounts: () => Promise.resolve([]) }),
      demoChat: () => createDemoChatClient({ connected: false }),
    });
    const offline = await screen.findByRole('button', { name: /Pokračovať bez účtu/ });
    act(() => {
      fireEvent.click(offline);
    });

    expect(await screen.findByRole('region', { name: 'Zdroje' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Pripojiť Slack' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Pridať e-mailový účet' })).toBeNull();
  });

  it('does not come back for someone who already uses Relay', async () => {
    renderApp({
      storage: storageWith({ mode: 'local' }),
      demo: () => ({ ...demoClient(), listAccounts: () => Promise.resolve([]) }),
    });

    await waitFor(() => {
      expect(useSessionStore.getState().phase).toBe('ready');
    });
    expect(screen.queryByRole('button', { name: /Pokračovať bez účtu/ })).toBeNull();
  });

  it('focuses the first wrong field of the server and of the new account', async () => {
    const server = await startContractServer();
    renderApp({ storage: memoryStorage() });
    fireEvent.click(await screen.findByRole('button', { name: /Pripojiť k serveru/ }));
    const address = screen.getByRole('textbox', { name: 'Adresa servera' });
    fireEvent.click(screen.getByRole('button', { name: /Pokračovať/ }));
    expect(address.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(address);

    fireEvent.change(address, { target: { value: server.url } });
    fireEvent.click(screen.getByRole('button', { name: /Pokračovať/ }));
    await screen.findByRole('heading', { name: 'Prihlásiť sa' });
    fireEvent.change(screen.getByRole('textbox', { name: 'E-mail' }), {
      target: { value: 'jan@domov.sk' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Prihlásiť sa/ }));

    const password = screen.getByLabelText('Heslo');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(password);
    await server.close();
  });
});
