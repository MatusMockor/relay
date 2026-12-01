// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoIds } from '@relay/client/demo';
import { setFolderEdit } from '../src/features/folders/edit/folder-edit-store';
import { SHORTCUT_GROUPS } from '../src/features/shortcuts/ShortcutsSheet';
import { MOD } from '../src/lib/platform-keys';
import { setUi, useUiStore } from '../src/state/ui-store';
import { openThreadBySubject, press } from './features-support';
import { openComposer, requestComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const start = async () => {
  renderApp();
  await screen.findByRole('listbox', { name: 'Konverzácie' });
};

const composer = () => screen.queryByRole('dialog', { name: 'Nová správa' });

const typeInto = (input: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(input, { target: { value } });
  });
};

describe('new message command', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it.each(['c', 'C'])('no longer opens the composer with the plain %s key', async (key) => {
    await start();
    expect(press(key, {}, document.body)).toBe(true);
    expect(composer()).toBeNull();
  });

  it.each([{ metaKey: true }, { ctrlKey: true }])(
    'leaves the shortcut to the native menu for %o',
    async (modifier) => {
      await start();
      expect(press('n', modifier, document.body)).toBe(true);
      expect(composer()).toBeNull();
    },
  );

  it('keeps the composer that was requested while the app was still starting', async () => {
    renderApp();
    expect(screen.queryByRole('listbox', { name: 'Konverzácie' })).toBeNull();
    requestComposer();

    await screen.findByRole('listbox', { name: 'Konverzácie' });

    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBeDefined();
  });

  it('keeps the message being written when asked again', async () => {
    await start();
    const body = within(openComposer()).getByRole('textbox', { name: 'Text správy' });
    typeInto(body, 'Rozpísaná správa');
    requestComposer();
    expect(screen.getByRole('textbox', { name: 'Text správy' })).toBe(body);
    expect(body).toHaveProperty('value', 'Rozpísaná správa');
  });

  it('keeps a half filled account form in settings', async () => {
    await start();
    act(() => {
      setUi({ overlay: { kind: 'settings', section: 'accounts', adding: true } });
    });
    const settings = screen.getByRole('dialog', { name: 'Nastavenia' });
    const email = within(settings).getAllByRole('textbox')[0] ?? settings;
    typeInto(email, 'jana@firma.sk');
    requestComposer();
    expect(composer()).toBeNull();
    expect(email.isConnected).toBe(true);
    expect(email).toHaveProperty('value', 'jana@firma.sk');
  });

  it('does not cover an open palette', async () => {
    await start();
    press('k', { ctrlKey: true }, document.body);
    requestComposer();
    expect(composer()).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Príkazy' })).toBeDefined();
  });

  it('keeps the name of a folder being created', async () => {
    setUi({ leftUser: true });
    await start();
    act(() => {
      setFolderEdit({ kind: 'create-label', accountId: demoIds.account('fl') });
    });
    const name = await screen.findByRole('textbox', { name: /štítk|štítok/i });
    typeInto(name, 'Faktúry');
    requestComposer();
    expect(composer()).toBeNull();
    expect(name.isConnected).toBe(true);
    expect(name).toHaveProperty('value', 'Faktúry');
  });

  it('leaves an inline reply alone and refuses to open over its send confirmation', async () => {
    await start();
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const reply = await screen.findByRole('textbox', { name: 'Odpoveď' });
    typeInto(reply, 'Rozpísaná odpoveď');
    press('Enter', { ctrlKey: true }, reply);
    requestComposer();
    expect(composer()).toBeNull();
    expect(screen.getByRole('alertdialog')).toBeDefined();
    press('Escape');

    const dialog = openComposer();
    expect(useUiStore.getState().reply?.text).toBe('Rozpísaná odpoveď');
    press('Escape', {}, dialog);

    expect(composer()).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Odpoveď' })).toBe(reply);
    expect(reply).toHaveProperty('value', 'Rozpísaná odpoveď');
  });

  it('shows the platform shortcut everywhere the key is listed', async () => {
    setUi({ leftUser: true });
    await start();
    const keys = `${MOD}N`;
    const sidebar = screen.getByRole('navigation', { name: 'Priečinky' });
    expect(sidebar.querySelector('.compose')?.textContent).toBe(`Napísať${keys}`);
    const writing = SHORTCUT_GROUPS.find(([title]) => title === 'Písanie')?.[1] ?? [];
    expect(writing[0]).toEqual(['Nová správa', [keys]]);

    press('k', { ctrlKey: true }, document.body);
    const palette = screen.getByRole('dialog', { name: 'Príkazy' });
    expect(within(palette).getByText('Napísať novú správu').closest('.pi')?.textContent).toContain(
      keys,
    );
    press('Escape');

    act(() => {
      setUi({ overlay: { kind: 'settings', section: 'keys', adding: false } });
    });
    const settings = screen.getByRole('dialog', { name: 'Nastavenia' });
    expect(within(settings).getByText(keys)).toBeDefined();
  });
});
