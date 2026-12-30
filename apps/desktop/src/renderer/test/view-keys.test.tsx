// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread, selectFolder } from '../src/features/mail/navigation';
import {
  AGENTS,
  chatWorkspaceFolder,
  type Folder,
  INBOX,
  NEXT,
  SOURCES,
} from '../src/state/folders';
import { useToastStore } from '../src/state/toast-store';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient, press } from './features-support';
import { renderApp, resetStores } from './support/render-app';

const folder = () => useUiStore.getState().folder;

const startIn = async (place: Folder) => {
  renderApp({ demo: demoClient });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  act(() => {
    selectFolder(place);
  });
};

const digit = (value: number, init: KeyboardEventInit) =>
  press(String(value), { code: `Digit${String(value)}`, ...init }, document.body);

const source = (value: number) => digit(value, { ctrlKey: true, altKey: true });

describe('keys of the main views', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('switches the main sources with a modifier and a digit', async () => {
    await startIn(INBOX);
    expect(source(1)).toBe(false);
    expect(folder()).toEqual(NEXT);
    source(4);
    expect(folder()).toEqual(AGENTS);
    source(9);
    expect(folder()).toEqual(SOURCES);
    source(8);
    expect(folder()).toEqual(INBOX);
    await waitFor(() => {
      source(2);
      expect(folder()).toEqual(chatWorkspaceFolder(demoChatIds.acme));
    });
  });

  it('keeps the digits with one modifier for the mail accounts', async () => {
    await startIn(NEXT);
    digit(1, { ctrlKey: true });
    expect(folder()).toEqual(INBOX);
    expect(useUiStore.getState().scope).not.toBe('all');
  });

  it('leaves characters typed with AltGr alone', async () => {
    await startIn(NEXT);
    const typed = digit(8, { ctrlKey: true, altKey: true, modifierAltGraph: true });
    expect(typed).toBe(true);
    expect(folder()).toEqual(NEXT);
  });

  it.each(['e', 'h', 'v', 'l', 'r', 'f', '#', '!', 'j', 'k', 'Enter', 'Tab', '1'])(
    'does nothing to mail with %s on Na rade',
    async (key) => {
      await startIn(INBOX);
      press('j', {}, document.body);
      act(() => {
        selectFolder(NEXT);
      });
      const before = useUiStore.getState();
      expect(press(key, {}, document.body)).toBe(true);
      expect(useUiStore.getState()).toEqual(before);
      expect(useToastStore.getState().toast).toBeNull();
    },
  );

  it.each([NEXT, AGENTS, SOURCES])('goes to a mail folder with G from $kind', async (place) => {
    await startIn(place);
    press('g', {}, document.body);
    press('t', {}, document.body);
    expect(folder()).toEqual({ kind: 'view', view: 'sent' });
  });

  it.each([NEXT, AGENTS, SOURCES, INBOX])('stays in $kind on Escape', async (place) => {
    await startIn(place);
    press('Escape', {}, document.body);
    expect(folder()).toEqual(place);
  });

  it('returns from a mail opened over Na rade with Escape and with history', async () => {
    const [thread] = (await demoClient().listThreads({ view: 'inbox' })).items;
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    await startIn(NEXT);
    act(() => {
      openThread(thread.id);
    });
    press('Escape', {}, document.body);
    expect(useUiStore.getState()).toMatchObject({ folder: NEXT, openThreadId: null });
    press('[', { ctrlKey: true, code: 'BracketLeft' }, document.body);
    await waitFor(() => {
      expect(useUiStore.getState().openThreadId).toBe(thread.id);
    });
  });

  it('lists the source keys in the shortcuts sheet', async () => {
    await startIn(NEXT);
    press('?', {}, document.body);
    const sheet = await screen.findByRole('dialog', { name: 'Klávesové skratky' });
    expect(sheet.textContent).toContain('Všetci agenti');
    expect(sheet.textContent).toContain('Prejsť v pošte na');
    act(() => {
      setUi({ overlay: null });
    });
  });
});
