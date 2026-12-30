// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rememberSearch } from '../src/features/search/recent-searches';
import { setUi, useUiStore } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { findOption, openHubPalette, openHubSearch, renderSearchHub } from './support/search-hub';

const RUN_TITLE = 'Opraviť faktúru po zmene ceny';

const target = (): Element => document.activeElement ?? document.body;

const hold = (init: KeyboardEventInit = {}): void => {
  fireEvent.keyDown(target(), { key: 'Enter', repeat: true, ...init });
};

const press = (init: KeyboardEventInit = {}): void => {
  fireEvent.keyDown(target(), { key: 'Enter', ...init });
};

const release = (): void => {
  fireEvent.keyUp(target(), { key: 'Enter' });
};

const fieldOf = (dialog: HTMLElement) => within(dialog).getByRole<HTMLInputElement>('combobox');

describe('held Enter', () => {
  beforeEach(() => {
    resetStores();
    window.localStorage.clear();
  });
  afterEach(() => {
    resetStores();
    window.localStorage.clear();
  });

  it('only fills in the recent search and opens a result with the next press', async () => {
    rememberSearch('opravit fakturu');
    const { opened } = renderSearchHub();
    await screen.findByText(RUN_TITLE);
    const dialog = await openHubSearch('');
    press();
    expect(fieldOf(dialog).value).toBe('opravit fakturu');
    await findOption(dialog, 'Agenti', RUN_TITLE);

    hold();
    hold();
    expect(opened).toEqual([]);
    expect(useUiStore.getState().overlay?.kind).toBe('search');

    release();
    press();
    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('only widens the search', async () => {
    renderSearchHub({
      folder: { kind: 'chatConversation', conversationId: demoChatIds.general },
    });
    await screen.findByText(RUN_TITLE);
    act(() => {
      setUi({ overlay: { kind: 'search' } });
    });
    const dialog = await screen.findByRole('dialog', { name: /Hľadať v konverzácii/ });
    fireEvent.change(fieldOf(dialog), { target: { value: 'opravit fakturu' } });
    await waitFor(() => {
      expect(within(dialog).getAllByRole('option')).toHaveLength(1);
    });
    press();
    const wider = await screen.findByRole('dialog', { name: /Hľadať vo workspace/ });
    await waitFor(() => {
      expect(fieldOf(wider).getAttribute('aria-activedescendant')).not.toBeNull();
    });
    const before = useUiStore.getState();
    hold();
    hold();

    expect(wider.getAttribute('aria-label')).toMatch(/Hľadať vo workspace/);
    expect(useUiStore.getState()).toBe(before);
  });

  it('does not open the whole list of results', async () => {
    renderSearchHub();
    const dialog = await openHubSearch('faktur');
    await findOption(dialog, 'Maily', 'faktúr');
    hold({ ctrlKey: true });

    expect(useUiStore.getState().overlay?.kind).toBe('search');
  });

  it('runs no command and nothing behind the palette after it closed', async () => {
    const { opened } = renderSearchHub();
    await screen.findByText(RUN_TITLE);
    await openHubPalette('na rade');
    hold();
    expect(useUiStore.getState().overlay?.kind).toBe('palette');

    press();
    expect(useUiStore.getState().overlay).toBeNull();
    hold();
    hold();
    expect(opened).toEqual([]);

    release();
    press();
    expect(opened).toHaveLength(1);
  });

  it('hands the text over to the search without opening its first result', async () => {
    const { opened } = renderSearchHub();
    await screen.findByText(RUN_TITLE);
    await openHubPalette('opravit fakturu po zmene');
    press();
    const search = await screen.findByRole('dialog', { name: 'Hľadať všade' });
    await findOption(search, 'Agenti', RUN_TITLE);
    hold();

    expect(opened).toEqual([]);
    expect(useUiStore.getState().overlay?.kind).toBe('search');
  });
});
