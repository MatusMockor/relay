// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import type { ChatConnection } from '@relay/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { keptOpenKey } from '../src/features/folders/workspace-fold';
import { workspaceStateOf } from '../src/features/folders/workspace-state';
import {
  CHAT_LATE_TEXT,
  CHAT_OUTAGE_TEXT,
  CHAT_SILENT_TEXT,
} from '../src/features/sources/use-chat-outage';
import { chatConversationFolder, chatWorkspaceFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { choose, menuLabels, rightClick } from './support/folder-menu';
import { resetStores } from './support/render-app';
import {
  currentRows,
  findRow,
  panel,
  press,
  renderSidebar,
  row,
  rowLabels,
} from './support/render-sidebar';

const ACME = 'Acme Digital';
const SEVERKA = 'Štúdio Severka';

const folder = () => useUiStore.getState().folder;

const group = (name: string) => within(panel().getByRole('group', { name }));

const keepToggle = (name: string) => group(name).getByRole('button', { name: 'Nechať rozbalené' });

const chatWith = (change: Partial<ChatConnection>): ChatClient => {
  const chat = createDemoChatClient();
  return {
    ...chat,
    listConnections: async () =>
      (await chat.listConnections()).map((connection) =>
        connection.id === demoChatIds.acme ? { ...connection, ...change } : connection,
      ),
  };
};

describe('Slack workspaces in the left panel', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('names every workspace with its unread count and connection', async () => {
    renderSidebar();
    const acme = await findRow(ACME);
    await waitFor(() => {
      expect(acme.querySelector('.n')?.textContent).toMatch(/^[1-9]\d*$/);
    });
    expect(within(acme).getByRole('img', { name: 'Pripojené' })).toBeDefined();
    expect(acme.title).toBe(`${ACME} - Pripojené`);
    expect(await findRow(SEVERKA)).toBeDefined();
    expect(row('vseobecne')).toBeNull();
    expect(row('novy-web')).toBeNull();
  });

  it('adds another workspace from the heading', async () => {
    renderSidebar();
    await findRow(ACME);
    press(panel().getByRole('button', { name: 'Pripojiť ďalší pracovný priestor' }));
    expect(useUiStore.getState().overlay).toMatchObject({ section: 'messenger' });
  });

  it('unfolds channels, people and groups of the selected workspace only', async () => {
    renderSidebar();
    press(await findRow(ACME));

    expect(folder()).toEqual(chatWorkspaceFolder(demoChatIds.acme));
    expect(currentRows()).toEqual([ACME]);
    expect(await findRow('vseobecne')).toBeDefined();
    expect(row('Zuzana Poláková')).not.toBeNull();
    expect(row('Peter Novák, Lucia Hrubá')).not.toBeNull();
    expect(row('novy-web')).toBeNull();

    press(await findRow('vseobecne'));
    expect(folder()).toEqual(chatConversationFolder(demoChatIds.general));
    expect(currentRows()).toEqual(['vseobecne']);
    expect(row(ACME)?.getAttribute('aria-expanded')).toBe('true');

    press(await findRow(SEVERKA));
    expect(row('vseobecne')).toBeNull();
    expect(await findRow('novy-web')).toBeDefined();
  });

  it('marks unread conversations in words too', async () => {
    renderSidebar({ folder: chatWorkspaceFolder(demoChatIds.severka) });
    const web = await findRow('novy-web');
    expect(web.className).toContain('unread');
    expect(within(web).getByRole('img', { name: 'Neprečítané' })).toBeDefined();
  });

  it('keeps a workspace unfolded and remembers it', async () => {
    renderSidebar();
    await findRow(ACME);
    expect(keepToggle(ACME).getAttribute('aria-pressed')).toBe('false');
    press(keepToggle(ACME));

    expect(await findRow('vseobecne')).toBeDefined();
    expect(folder()).toEqual({ kind: 'next' });
    expect(keepToggle(ACME).getAttribute('aria-pressed')).toBe('true');
    expect(useUiStore.getState().collapsed[keptOpenKey(demoChatIds.acme)]).toBe(true);

    press(await findRow(SEVERKA));
    expect(row('vseobecne')).not.toBeNull();
    expect(row('novy-web')).not.toBeNull();

    press(keepToggle(ACME));
    expect(row('vseobecne')).toBeNull();
  });

  it('offers to keep a workspace unfolded in its context menu', async () => {
    renderSidebar();
    rightClick(await findRow(ACME));
    expect(menuLabels()).toEqual(['Nechať rozbalené', 'Skryť zdroj']);
    await choose('Nechať rozbalené');
    expect(await findRow('vseobecne')).toBeDefined();
    rightClick(await findRow(ACME));
    expect(menuLabels()).toEqual(['Nenechávať rozbalené', 'Skryť zdroj']);
  });

  it('hides every workspace with the source', async () => {
    renderSidebar();
    rightClick(await findRow(ACME));
    await choose('Skryť zdroj');
    await waitFor(() => {
      expect(rowLabels()).not.toContain(SEVERKA);
    });
    expect(row('Slack')).toBeNull();
  });

  it('tells a rejected token from a healthy connection', async () => {
    renderSidebar({
      services: { chat: chatWith({ status: 'error', lastError: 'Slack token už neplatí' }) },
    });
    const acme = await findRow(ACME);
    expect(within(acme).getByRole('img', { name: 'Chyba pripojenia' })).toBeDefined();
    expect(acme.title).toContain('Slack token už neplatí');
    const severka = await findRow(SEVERKA);
    expect(within(severka).getByRole('img', { name: 'Pripojené' })).toBeDefined();
    expect(screen.queryAllByRole('img', { name: 'Chyba pripojenia' })).toHaveLength(1);
  });

  it('gives each connection state its own words', () => {
    const ok = { status: 'ok', lastError: null } as const;
    expect(workspaceStateOf(ok, null)).toMatchObject({ tone: 'ok', label: 'Pripojené' });
    expect(workspaceStateOf(ok, CHAT_LATE_TEXT)).toEqual({
      tone: 'wait',
      label: 'Správy meškajú',
      detail: CHAT_LATE_TEXT,
    });
    expect(workspaceStateOf(ok, CHAT_SILENT_TEXT)).toEqual({
      tone: 'wait',
      label: 'Správy meškajú',
      detail: CHAT_SILENT_TEXT,
    });
    expect(workspaceStateOf({ ...ok, status: 'connecting' }, CHAT_OUTAGE_TEXT)).toEqual({
      tone: 'wait',
      label: 'Odpojené',
      detail: CHAT_OUTAGE_TEXT,
    });
    expect(workspaceStateOf({ status: 'error', lastError: null }, null).detail).toBe(
      'Pripojenie nefunguje',
    );
  });
});
