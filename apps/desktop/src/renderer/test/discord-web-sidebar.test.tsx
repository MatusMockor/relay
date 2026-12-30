// @vitest-environment jsdom
import type { DiscordShortcut } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { renderApp, resetStores, storageWith } from './support/render-app';
import { resetWithSidebar, sidebar } from './support/task-systems';

const GENERAL: DiscordShortcut = {
  id: 'general',
  serverId: '123456789012345678',
  channelId: null,
  label: 'Komunita',
};

const start = (discord: boolean) =>
  renderApp({
    storage: storageWith({
      mode: 'local',
      hiddenSources: discord ? [] : ['discord'],
      discord: { shortcuts: [GENERAL], notifications: false },
    }),
  });

describe('Discord shortcut in the sidebar', () => {
  beforeEach(resetWithSidebar);
  afterEach(resetStores);

  it('opens the Discord view and returns to the start of Relay', async () => {
    start(true);
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    fireEvent.click(await within(sidebar()).findByRole('button', { name: /^Discord.*Web/ }));
    fireEvent.click(await within(sidebar()).findByRole('button', { name: /Komunita/ }));
    expect(await screen.findByRole('region', { name: 'Discord - Komunita' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Otvoriť Discord' })).toBeDefined();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Späť do Relay' }));
    });
    expect(useUiStore.getState().folder).toEqual(NEXT);
    expect(screen.queryByRole('region', { name: 'Discord - Komunita' })).toBeNull();
  });

  it('shows nothing about Discord while it is hidden', async () => {
    start(false);
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    await waitFor(() => {
      expect(within(sidebar()).queryByRole('button', { name: /Discord|Komunita/ })).toBeNull();
    });
  });
});
