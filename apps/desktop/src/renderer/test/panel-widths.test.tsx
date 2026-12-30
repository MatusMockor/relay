// @vitest-environment jsdom
import { DEFAULT_DEVICE_SETTINGS } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient } from './features-support';
import { renderApp, resetStores, storageWith } from './support/render-app';

const LIST = { list: 420, rightPanel: 320 };

const sidebarWidth = () => screen.getByRole('navigation', { name: 'Zdroje' }).style.width;

const startWith = async (sidebar: number) => {
  window.innerWidth = 1440;
  const storage = storageWith({ mode: 'local', panelWidths: { ...LIST, sidebar } });
  renderApp({ demo: demoClient, storage });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  act(() => {
    setUi({ leftUser: true });
  });
};

describe('width of the left panel', () => {
  const width = window.innerWidth;

  beforeEach(resetStores);
  afterEach(() => {
    window.innerWidth = width;
    resetStores();
  });

  it('is 242 px on a new device', () => {
    expect(DEFAULT_DEVICE_SETTINGS.panelWidths.sidebar).toBe(242);
    expect(useUiStore.getInitialState().widths.sidebar).toBe(242);
  });

  it.each([214, 232])('grows from the earlier default of %i px', async (earlier) => {
    await startWith(earlier);
    await waitFor(() => {
      expect(useUiStore.getState().widths).toEqual({ sidebar: 242, rightPanel: 320 });
    });
    expect(sidebarWidth()).toBe('242px');
  });

  it.each([190, 260, 340])('stays at the %i px the owner chose', async (chosen) => {
    await startWith(chosen);
    await waitFor(() => {
      expect(useUiStore.getState().widths.sidebar).toBe(chosen);
    });
    expect(sidebarWidth()).toBe(`${String(chosen)}px`);
  });
});
