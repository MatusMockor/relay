// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openConversation, selectFolder } from '../src/features/mail/navigation';
import {
  AGENTS,
  chatWorkspaceFolder,
  DISCORD_HOME,
  type Folder,
  INBOX,
  NEXT,
  SOURCES,
} from '../src/state/folders';
import { demoClient } from './features-support';
import { renderApp, resetStores } from './support/render-app';

const footer = () => screen.queryByRole('contentinfo', { name: 'Klávesy v zozname' });

const start = async () => {
  renderApp({ demo: demoClient, now: () => new Date(2026, 11, 30, 9) });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
};

const show = (folder: Folder) => {
  act(() => {
    selectFolder(folder);
  });
};

describe('top bar of each view', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('names Na rade with the date of today', async () => {
    await start();
    show(NEXT);
    expect(document.querySelector('.a-title')?.textContent).toBe('Na radeStreda 30. decembra');
    expect(document.title).toBe('Relay · Na rade');
  });

  it.each([
    [AGENTS, 'Prehľad agentov', 'Relay · Agenti'],
    [SOURCES, 'Zdroje', 'Relay · Zdroje'],
    [DISCORD_HOME, 'Discord', 'Relay · Discord'],
  ] as const)('names $kind in the bar and in the window title', async (folder, name, title) => {
    await start();
    show(folder);
    expect(screen.getAllByRole('heading', { level: 2, name }).length).toBeGreaterThan(0);
    expect(document.title).toBe(title);
  });

  it.each([NEXT, AGENTS, SOURCES, INBOX])(
    'keeps history, search, AI and settings within reach in $kind',
    async (folder) => {
      await start();
      show(folder);
      ['Hľadať všade', 'Spýtať sa AI', 'Nastavenia'].forEach((name) => {
        expect(screen.getByRole('button', { name })).toBeDefined();
      });
      expect(screen.getByRole('button', { name: /^Späť/ })).toBeDefined();
      expect(screen.getByRole('button', { name: /^Dopredu/ })).toBeDefined();
    },
  );

  it('keeps the split tabs in mail and follows an open conversation in the title', async () => {
    await start();
    expect(screen.getAllByRole('tab', { name: /Dôležité/ }).length).toBeGreaterThan(0);
    expect(document.title).toBe('Relay · Pošta');
    act(() => {
      openConversation(demoChatIds.general);
    });
    expect(document.title).toBe('Relay · Slack');
  });

  it('names the Slack workspace with the state of its connection', async () => {
    await start();
    show(chatWorkspaceFolder(demoChatIds.acme));
    const heading = await screen.findByRole('heading', { level: 2, name: /^Acme Digital/ });
    expect(heading.querySelector('.stat')?.textContent).toMatch(/\S/);
  });

  it('shows the key hints only under the lists of Na rade and agents', async () => {
    await start();
    expect(footer()).toBeNull();
    show(NEXT);
    expect(footer()).not.toBeNull();
    show(AGENTS);
    expect(footer()).not.toBeNull();
    show(SOURCES);
    expect(footer()).toBeNull();
  });
});
