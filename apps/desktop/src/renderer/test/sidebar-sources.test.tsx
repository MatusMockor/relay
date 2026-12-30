// @vitest-environment jsdom
import {
  buildDemoState,
  createDemoChatClient,
  createDemoMailClient,
  demoChatIds,
} from '@relay/client/demo';
import { type DiscordShortcut, SOURCE_KEYS } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DISCORD_HOME, INBOX } from '../src/state/folders';
import { CHECKS_STOP_NOTE } from '../src/features/discord-launch/use-hide-note';
import { undoLast, useToastStore } from '../src/state/toast-store';
import { useUiStore } from '../src/state/ui-store';
import { choose, menuLabels, rightClick } from './support/folder-menu';
import { AgentBridgeStub } from './support/agent-bridge';
import { runService } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { savedApplication } from './support/discord-launch-bridge';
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
import { taskSystemClient } from './support/task-systems';

const GENERAL: DiscordShortcut = {
  id: 'general',
  serverId: '123456789012345678',
  channelId: null,
  label: 'Komunita',
};

const FIXES: DiscordShortcut = {
  id: 'fixes',
  serverId: '123456789012345678',
  channelId: '223456789012345678',
  label: 'Opravy',
};

const DISCORD = { shortcuts: [GENERAL, FIXES], notifications: false };

const withoutAccounts = () =>
  createDemoMailClient({ aiStepMs: 0, state: { ...buildDemoState(new Date()), accounts: [] } });

const folder = () => useUiStore.getState().folder;

const linkOf = (label: string) => row(label)?.querySelector('.src-link')?.textContent;

describe('sources in the left panel', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('lists the sources in the approved order with mail as one row', async () => {
    renderSidebar({
      agents: new AgentBridgeStub(),
      settings: { discord: DISCORD },
      services: { client: taskSystemClient({ linear: false }) },
    });
    await findRow('Acme Digital');
    await findRow('Acme Jira');
    await waitFor(() => {
      expect(linkOf('Paperclip')).toBe('Pripojiť');
    });

    expect(rowLabels()).toEqual([
      'Na rade',
      'Acme Digital',
      'Štúdio Severka',
      'Discord',
      'T3 Code',
      'Hermes',
      'Paperclip',
      'Acme Jira',
      'Pošta',
      'Spravovať zdroje',
      'Klávesové skratky',
    ]);
    expect(row('Pošta')?.textContent).toMatch(/^Pošta\d+ úč(et|ty|tov)$/);
    expect(currentRows()).toEqual(['Na rade']);
  });

  it('offers to connect every visible source that is missing', async () => {
    renderSidebar({
      agents: new AgentBridgeStub(),
      services: {
        client: withoutAccounts(),
        chat: createDemoChatClient({ connected: false }),
      },
    });
    await waitFor(() => {
      expect(['Slack', 'Discord', 'T3 Code', 'Hermes', 'Paperclip', 'Pošta'].map(linkOf)).toEqual(
        SOURCE_KEYS.map(() => 'Pripojiť'),
      );
    });
    expect(row('Všetci agenti')).toBeNull();
    expect(panel().getByRole('button', { name: 'Správy' })).toBeDefined();

    press(await findRow('Slack'));
    expect(useUiStore.getState().overlay).toMatchObject({ section: 'messenger' });
    press(await findRow('Hermes'));
    expect(useUiStore.getState().overlay).toMatchObject({ section: 'hermes', adding: true });
    press(await findRow('Pošta'));
    expect(useUiStore.getState().overlay).toMatchObject({ section: 'accounts', adding: true });
  });

  it('opens the page of Discord that has only its application', async () => {
    const stub = new DiscordHomeBridgeStub();
    stub.launch.change({ application: savedApplication });
    renderSidebar({ bridge: stub.bridge });
    await waitFor(() => {
      expect(row('Discord')?.title).toBe('Discord - oficiálny web, skratky a kontroly');
    });

    press(await findRow('Discord'));

    expect(folder()).toEqual(DISCORD_HOME);
    expect(useUiStore.getState().overlay).toBeNull();
    expect(row('Pridať skratku')).not.toBeNull();
  });

  it('says that Slack works only in local mode instead of offering to connect it', async () => {
    renderSidebar({ services: { mode: 'synced', chat: undefined } });
    const slack = await findRow('Slack');

    expect(slack.textContent).toContain('Len lokálne');
    expect(slack.textContent).toContain('Slack funguje len v lokálnom režime.');
    expect(slack.title).toBe('Slack funguje len v lokálnom režime.');
    expect(linkOf('Slack')).toBeUndefined();
    press(slack);
    expect(folder()).toEqual({ kind: 'sources' });
    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('shows no hidden source and no empty heading', async () => {
    renderSidebar({ settings: { hiddenSources: [...SOURCE_KEYS], discord: DISCORD } });
    await waitFor(() => {
      expect(rowLabels()).toEqual(['Na rade', 'Spravovať zdroje', 'Klávesové skratky']);
    });
    expect(panel().queryAllByRole('heading')).toEqual([]);
  });

  it('keeps the Discord row in place while Slack connects or disconnects', async () => {
    const chat = createDemoChatClient();
    renderSidebar({ settings: { discord: DISCORD }, services: { chat } });
    await findRow('Acme Digital');
    const discord = await findRow('Discord');
    discord.focus();
    await act(async () => {
      await chat.disconnect(demoChatIds.acme);
      await chat.disconnect(demoChatIds.severka);
    });
    await waitFor(() => {
      expect(linkOf('Slack')).toBe('Pripojiť');
    });

    expect(row('Discord')).toBe(discord);
    expect(document.activeElement).toBe(discord);
    press(panel().getByRole('button', { name: 'Správy' }));
    expect(row('Discord')).toBeNull();
    expect(row('Slack')).toBeNull();
  });

  it('hides a source from its context menu and brings it back with undo', async () => {
    const platform = renderSidebar({ settings: { discord: DISCORD } });
    rightClick(await findRow('Discord'));
    expect(menuLabels()).toEqual(['Skryť zdroj']);
    await choose('Skryť zdroj');

    await waitFor(() => {
      expect(row('Discord')).toBeNull();
    });
    expect((await platform.deviceSettings()).hiddenSources).toEqual(['discord']);
    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toContain('Discord: zdroj je skrytý');
    });

    act(undoLast);
    expect(await findRow('Discord')).toBeDefined();
    expect((await platform.deviceSettings()).hiddenSources).toEqual([]);
  });

  it.each(['Acme Digital', 'T3 Code', 'Pošta'])(
    'offers to hide the source at %s',
    async (label) => {
      renderSidebar({ agents: new AgentBridgeStub() });
      rightClick(await findRow(label));
      expect(menuLabels()).toContain('Skryť zdroj');
    },
  );

  it('unfolds Discord only while it is open', async () => {
    renderSidebar({ settings: { discord: DISCORD } });
    const discord = await findRow('Discord');
    expect(discord.textContent).toBe('DiscordWeb');
    expect(discord.getAttribute('aria-expanded')).toBe('false');
    expect(row('Komunita')).toBeNull();

    press(discord);
    expect(folder()).toEqual({ kind: 'discordHome' });
    expect(row('Discord')?.getAttribute('aria-expanded')).toBe('true');
    press(await findRow('Opravy'));
    expect(folder()).toEqual({ kind: 'discord', shortcutId: 'fixes' });
    expect(currentRows()).toEqual(['Opravy']);
    press(await findRow('Pridať skratku'));
    expect(useUiStore.getState().overlay).toMatchObject({ section: 'discord' });

    press(await findRow('Na rade'));
    expect(row('Komunita')).toBeNull();
  });

  it('opens the inbox with one click and unfolds the whole mail tree', async () => {
    renderSidebar();
    const mail = await findRow('Pošta');
    expect(row('Doručená pošta')).toBeNull();
    expect(panel().queryByRole('button', { name: /Napísať/ })).toBeNull();

    press(mail);
    expect(folder()).toEqual(INBOX);
    expect(row('Pošta')?.getAttribute('aria-expanded')).toBe('true');
    expect(currentRows()).toEqual(['Doručená pošta']);
    expect(panel().getByRole('button', { name: /Prepnúť účet/ })).toBeDefined();
    expect(panel().getByRole('button', { name: /Napísať/ })).toBeDefined();
    expect(await panel().findByRole('region', { name: 'eFabrica' })).toBeDefined();

    press(await findRow('Odoslané'));
    expect(currentRows()).toEqual(['Odoslané']);
    press(await findRow('Pošta'));
    expect(folder()).toEqual(INBOX);
  });

  it('scrolls the mail tree apart from the sources', async () => {
    renderSidebar({ folder: INBOX });
    const tree = (await findRow('Doručená pošta')).closest('.fold-tree');

    expect(tree).not.toBeNull();
    expect(tree?.contains(row('Pošta'))).toBe(false);
    expect(tree?.contains(row('Na rade'))).toBe(false);
    expect(row('Na rade')?.closest('.fold-list')?.contains(tree)).toBe(false);
  });

  it('keeps sources, shortcuts, the mode and the version at the bottom', async () => {
    renderSidebar();
    press(await findRow('Spravovať zdroje'));
    expect(folder()).toEqual({ kind: 'sources' });
    expect(currentRows()).toEqual(['Spravovať zdroje']);
    press(await findRow('Klávesové skratky'));
    expect(useUiStore.getState().overlay).toEqual({ kind: 'shortcuts' });
    expect(panel().getByRole('button', { name: 'Lokálny režim' })).toBeDefined();
    expect(panel().getByRole('button', { name: /^Relay/ })).toBeDefined();
  });

  it('names every row in a tooltip for a narrow panel', async () => {
    renderSidebar({ folder: INBOX, width: 180, settings: { discord: DISCORD } });
    await findRow('Discord');
    const untitled = panel()
      .getAllByRole('button')
      .filter((button) => button.querySelector('.fl') !== null)
      .filter((button) => !button.title.includes(button.querySelector('.fl')?.textContent ?? ''))
      .map((button) => button.textContent);
    expect(untitled).toEqual([]);
  });

  it('says in the menu that checks stop while Discord is hidden, if the service is on', async () => {
    const stub = new DiscordHomeBridgeStub();
    runService(stub);
    renderSidebar({ bridge: stub.bridge, settings: { discord: DISCORD } });
    rightClick(await findRow('Discord'));
    await choose('Skryť zdroj');

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toContain(CHECKS_STOP_NOTE);
    });
    expect(stub.launch.sent('setEnabled')).toEqual([]);
  });
});
