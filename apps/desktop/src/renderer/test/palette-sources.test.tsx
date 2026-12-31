// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Folder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub } from './support/agent-bridge';
import { resetStores } from './support/render-app';
import {
  groupNames,
  openHubPalette,
  pressEnter,
  renderSearchHub,
  SHORTCUT,
} from './support/search-hub';

const labelsIn = (dialog: HTMLElement, group: string): string[] =>
  [...within(dialog).getByRole('group', { name: group }).querySelectorAll('.lb')].map(
    (label) => label.firstChild?.textContent ?? '',
  );

const type = (dialog: HTMLElement, value: string): void => {
  fireEvent.change(within(dialog).getByRole('combobox'), { target: { value } });
};

describe('command palette as a switch between sources', () => {
  beforeEach(() => {
    resetStores();
  });
  afterEach(() => {
    resetStores();
  });

  it('starts with the sources and continues with mail commands', async () => {
    renderSearchHub();
    const dialog = await openHubPalette();

    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toEqual([
        'Na rade',
        'Acme Digital',
        'Štúdio Severka',
        'Discord',
        'Všetci agenti',
        'Paperclip',
        'Pošta',
        'Všetky správy',
        'Spravovať zdroje',
        'Pripojiť T3 Code',
        'Pripojiť Hermes',
      ]);
    });
    expect(groupNames(dialog)).toEqual(['Zdroje', 'Akcie']);
    expect(labelsIn(dialog, 'Akcie')[0]).toBe('Napísať novú správu');
  });

  it.each<[string, Folder]>([
    ['na rade', { kind: 'next' }],
    ['studio severka', { kind: 'chatWorkspace', connectionId: demoChatIds.severka }],
    ['vseobecne', { kind: 'chatConversation', conversationId: demoChatIds.general }],
    ['discord', { kind: 'discordHome' }],
    ['faktury a platby', { kind: 'discord', shortcutId: SHORTCUT.id }],
    ['vsetci agenti', { kind: 'agents', source: null }],
    ['paperclip', { kind: 'agents', source: 'paperclip' }],
    ['posta', { kind: 'inbox', splitId: null }],
    ['kos', { kind: 'view', view: 'trash' }],
    ['vsetky spravy', { kind: 'unified' }],
    ['spravovat zdroje', { kind: 'sources' }],
  ])('goes to the place typed as "%s"', async (query, folder) => {
    renderSearchHub({ folder: { kind: 'view', view: 'sent' } });
    const dialog = await openHubPalette();
    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toContain('Paperclip');
      expect(labelsIn(dialog, 'Zdroje')).toContain('Štúdio Severka');
    });
    type(dialog, query);
    pressEnter(dialog);

    expect(useUiStore.getState()).toMatchObject({ overlay: null, folder });
  });

  it.each([
    ['pripojit hermes', 'hermes'],
    ['nastavenia notifikacie', 'notifications'],
    ['nastavenia vzhlad', 'look'],
  ])('opens the settings typed as "%s"', async (query, section) => {
    renderSearchHub();
    const dialog = await openHubPalette();
    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toContain('Pripojiť Hermes');
    });
    type(dialog, query);
    pressEnter(dialog);

    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section });
  });

  it('offers neither hidden sources nor their connecting', async () => {
    renderSearchHub({
      agents: new AgentBridgeStub(),
      hiddenSources: ['slack', 'discord', 'hermes', 'mail'],
    });
    const dialog = await openHubPalette();

    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toEqual([
        'Na rade',
        'Všetci agenti',
        'Spravovať zdroje',
        'Pripojiť T3 Code',
        'Pripojiť Paperclip',
      ]);
    });
    expect(labelsIn(dialog, 'Akcie')).not.toContain('Napísať novú správu');
  });

  it('offers nothing of hidden mail, not even for an open thread', async () => {
    renderSearchHub({ hiddenSources: ['mail'], folder: { kind: 'inbox', splitId: null } });
    const dialog = await openHubPalette();
    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toContain('Paperclip');
    });
    const everything = within(dialog)
      .getAllByRole('option')
      .map((row) => row.textContent);
    expect(everything.filter((text) => /pošt|mail|účet|účty/i.test(text))).toEqual([]);
    expect(labelsIn(dialog, 'Akcie')).not.toContain('Hotovo');

    ['faktura', 'ucet', 'kos', 'odpovedat', 'dolezite'].forEach((query) => {
      type(dialog, query);
      const ids = labelsIn(dialog, 'Hľadanie');
      expect(ids).toEqual([`Hľadať „${query}“ všade`]);
      expect(groupNames(dialog)).not.toContain('Konverzácie');
      expect(dialog.textContent).not.toMatch(/Účet:|Pridať účet|Odpovedať|Prejsť na/);
    });
  });

  it('links the field to the highlighted option', async () => {
    renderSearchHub();
    const dialog = await openHubPalette();
    await waitFor(() => {
      expect(labelsIn(dialog, 'Zdroje')).toContain('Paperclip');
    });
    const field = within(dialog).getByRole('combobox', { name: 'Hľadať príkaz' });
    const list = within(dialog).getByRole('listbox', { name: 'Výsledky' });
    const options = within(list).getAllByRole('option');
    const selected = () =>
      options.filter((option) => option.getAttribute('aria-selected') === 'true');
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(field.getAttribute('aria-controls')).toBe(list.id);
    expect(within(list).queryAllByRole('button')).toEqual([]);
    expect(selected()).toEqual([options[0]]);
    expect(field.getAttribute('aria-activedescendant')).toBe(options[0]?.id);

    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(selected()).toEqual([options[1]]);
    expect(field.getAttribute('aria-activedescendant')).toBe(options[1]?.id);
    expect(new Set(options.map(({ id }) => id)).size).toBe(options.length);

    fireEvent.mouseMove(options[3] ?? list);
    expect(field.getAttribute('aria-activedescendant')).toBe(options[3]?.id);
    expect(document.activeElement).toBe(field);
  });

  it('hands the typed text over to the search when no command matches', async () => {
    renderSearchHub();
    const dialog = await openHubPalette('tortička v kuchynke');
    expect(dialog.querySelector('.pi.on')?.textContent).toBe('Hľadať „tortička v kuchynke“ všade');
    pressEnter(dialog);

    const search = await screen.findByRole('dialog', { name: 'Hľadať všade' });
    expect(within(search).getByRole<HTMLInputElement>('combobox').value).toBe(
      'tortička v kuchynke',
    );
    await waitFor(() => {
      expect(within(search).getByRole('group', { name: 'Slack' }).textContent).toContain(
        'tortička',
      );
    });
  });
});
