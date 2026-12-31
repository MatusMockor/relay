// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoChatClient,
  createDemoMailClient,
  type DemoMailClientOptions,
} from '@relay/client/demo';
import type { DeviceSettings } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appHistory } from '../src/features/history/app-history';
import { INBOX, NEXT, SOURCES } from '../src/state/folders';
import { INITIAL_UI, useUiStore } from '../src/state/ui-store';
import { demoClient, gate, settle } from './features-support';
import { renderApp, resetStores, storageWith } from './support/render-app';

const withoutAccounts = (options: DemoMailClientOptions = {}): MailClient =>
  createDemoMailClient({
    aiStepMs: 0,
    state: { ...buildDemoState(new Date()), accounts: [] },
    ...options,
  });

const shortcut = { id: 'a', serverId: '123456789012345678', channelId: null, label: 'Komunita' };

const start = (demo: () => MailClient, settings: Partial<DeviceSettings> = {}) =>
  renderApp({
    folder: INITIAL_UI.folder,
    demo,
    demoChat: () => createDemoChatClient({ connected: false }),
    storage: storageWith({ mode: 'local', ...settings }),
  });

const folder = () => useUiStore.getState().folder;

describe('the folder Relay opens on', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is Na rade with a connected source', async () => {
    start(demoClient);

    expect(await screen.findByRole('region', { name: 'Na rade' })).toBeDefined();
    await settle();
    expect(folder()).toEqual(NEXT);
  });

  it('is the sources page when nothing is connected, without a step back', async () => {
    const held = gate();
    start(() => withoutAccounts({ accountReads: held.wait }));
    await waitFor(() => {
      expect(document.querySelector('.a-main [aria-busy="true"]')).not.toBeNull();
    });
    expect(screen.queryByRole('region', { name: 'Na rade' })).toBeNull();

    held.open();

    expect(await screen.findByRole('region', { name: 'Zdroje' })).toBeDefined();
    expect(folder()).toEqual(SOURCES);
    expect(appHistory.can('back')).toBe(false);
  });

  it('counts a Discord shortcut as a connected source', async () => {
    start(() => withoutAccounts(), { discord: { shortcuts: [shortcut], notifications: false } });

    expect(await screen.findByRole('region', { name: 'Na rade' })).toBeDefined();
  });

  it('is Na rade when the accounts cannot be read', async () => {
    start(() =>
      createDemoMailClient({
        aiStepMs: 0,
        accountReads: () => Promise.reject(new Error('offline')),
      }),
    );

    expect(await screen.findByRole('region', { name: 'Na rade' })).toBeDefined();
    await settle();
    expect(folder()).toEqual(NEXT);
  });

  it('decides only once, so Na rade stays reachable without any source', async () => {
    start(() => withoutAccounts());
    await screen.findByRole('region', { name: 'Zdroje' });
    act(() => {
      useUiStore.setState({ leftUser: true });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Na rade' }));

    expect(await screen.findByRole('region', { name: 'Na rade' })).toBeDefined();
    await settle();
    expect(folder()).toEqual(NEXT);
  });

  it('leaves a mail folder once mail is hidden', async () => {
    start(demoClient, { hiddenSources: ['mail'] });
    await screen.findByRole('region', { name: 'Na rade' });
    act(() => {
      useUiStore.setState({ folder: INBOX });
    });

    await waitFor(() => {
      expect(folder()).toEqual(NEXT);
    });
  });
});
