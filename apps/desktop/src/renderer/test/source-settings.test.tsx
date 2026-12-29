// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import {
  type ConnectChatInput,
  DEFAULT_DEVICE_SETTINGS,
  type DeviceSettings,
  type SettingsSection,
} from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DEVICE_SETTINGS_KEY } from '../src/platform/BrowserPlatform';
import { setUi } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { renderSources } from './support/source-app';

const NOTIFICATIONS = 'Upozornenia z Discordu';
const SERVER = '123456789012345678';
const CHANNEL = '223456789012345678';
const USER_TOKEN = ['xoxp', 'test', '1'].join('-');
const APP_TOKEN = ['xapp', 'test', '1'].join('-');

const openSettings = (section: SettingsSection): void => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section, adding: false } });
  });
};

const type = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

const click = (name: string): void => {
  fireEvent.click(
    within(screen.getByRole('dialog', { name: 'Nastavenia' })).getByRole('button', { name }),
  );
};

const toggle = (name: string): void => {
  fireEvent.click(screen.getByRole('switch', { name }));
};

const tabs = (): string[] =>
  within(screen.getByRole('tablist', { name: 'Sekcie nastavení' }))
    .getAllByRole('tab')
    .map((tab) => tab.textContent);

const stored = (storage: { readonly data: Map<string, string> }): DeviceSettings =>
  JSON.parse(storage.data.get(DEVICE_SETTINGS_KEY) ?? '{}') as DeviceSettings;

describe('settings of chat, discord and agents', () => {
  afterEach(resetStores);

  it('hides the sections until their feature is switched on', async () => {
    const { storage } = await renderSources();
    openSettings('about');
    const before = tabs();
    expect(before).not.toEqual(expect.arrayContaining(['Slack']));
    expect(screen.queryByText('Zdroje')).toBeNull();

    toggle('Slack');
    await waitFor(() => {
      expect(tabs()).toContain('Slack');
    });
    expect(tabs()).not.toContain('Discord');
    expect(stored(storage).features.chat).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Slack' })).toHaveProperty('disabled', false);
    });

    toggle('Slack');
    await waitFor(() => {
      expect(tabs()).toEqual(before);
    });
  });

  it('offers launching from Discord only with launching of agents', async () => {
    await renderSources({ features: { discord: true } });
    openSettings('about');
    expect(tabs()).not.toContain('Spúšťanie z Discordu');

    toggle('Spúšťanie agentov');
    await waitFor(() => {
      expect(tabs()).toContain('Spúšťanie z Discordu');
    });
    openSettings('discordLaunch');
    expect(screen.getByText(/funguje len v aplikácii Relay pre počítač/)).toBeDefined();
  });

  it('connects a workspace with hidden tokens and forgets them afterwards', async () => {
    const received: ConnectChatInput[] = [];
    const demo = createDemoChatClient({ connected: false });
    const { storage } = await renderSources({
      features: { chat: true },
      demoChat: () => ({
        ...demo,
        connect: (input) => {
          received.push(input);
          return received.length === 1
            ? Promise.reject(new Error('odmietnuté'))
            : demo.connect(input);
        },
      }),
    });
    openSettings('messenger');
    await screen.findByRole('form', { name: 'Pripojiť Slack' });
    expect(screen.getByLabelText('Používateľský token')).toHaveProperty('type', 'password');
    expect(screen.getByLabelText('Token aplikácie')).toHaveProperty('type', 'password');

    type('Používateľský token', 'xoxc-nie');
    type('Token aplikácie', APP_TOKEN);
    click('Pripojiť');
    expect(screen.getByText('Používateľský token musí začínať na xoxp-')).toBeDefined();
    expect(received).toEqual([]);

    type('Používateľský token', USER_TOKEN);
    click('Pripojiť');
    await screen.findByRole('alert');
    expect(screen.getByLabelText('Používateľský token')).toHaveProperty('value', '');
    expect(screen.getByLabelText('Token aplikácie')).toHaveProperty('value', '');

    type('Používateľský token', USER_TOKEN);
    type('Token aplikácie', APP_TOKEN);
    click('Pripojiť');
    expect(await screen.findByRole('region', { name: /^Slack / })).toBeDefined();
    expect(received).toHaveLength(2);
    expect([...storage.data.values()].join()).not.toContain(USER_TOKEN);
  });

  it('changes agent access and picked conversations and disconnects a workspace', async () => {
    const demo = createDemoChatClient();
    await renderSources({ features: { chat: true }, demoChat: () => demo });
    openSettings('messenger');
    const card = within(await screen.findByRole('region', { name: 'Slack Acme Digital' }));

    fireEvent.click(card.getByRole('switch', { name: /^Prístup pre agentov/ }));
    await waitFor(async () => {
      const acme = (await demo.listConnections()).find((item) => item.id === demoChatIds.acme);
      expect(acme?.agentAccess).toBe(true);
    });

    fireEvent.click(card.getByRole('radio', { name: 'Len vybrané' }));
    const picker = await card.findByRole('switch', { name: 'Zobraziť #kavicka' });
    const visible = picker.getAttribute('aria-checked') === 'true';
    fireEvent.click(picker);
    await waitFor(async () => {
      const random = (await demo.listConversations()).find(
        (item) => item.id === demoChatIds.random,
      );
      expect(random?.visible).toBe(!visible);
    });

    fireEvent.click(card.getByRole('button', { name: 'Odpojiť' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Odpojiť/ }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Slack Acme Digital' })).toBeNull();
    });
  });

  it('switches discord notifications on and off without touching the shortcuts', async () => {
    const shortcuts = [{ id: 'komunita', serverId: SERVER, channelId: CHANNEL, label: 'Komunita' }];
    const { storage } = await renderSources({
      features: { discord: true },
      discord: { ...DEFAULT_DEVICE_SETTINGS.discord, shortcuts },
    });
    openSettings('discord');
    const checked = () =>
      screen.getByRole('switch', { name: NOTIFICATIONS }).getAttribute('aria-checked');
    await screen.findByRole('switch', { name: NOTIFICATIONS });
    expect(checked()).toBe('false');

    toggle(NOTIFICATIONS);
    await waitFor(() => {
      expect(checked()).toBe('true');
    });
    expect(stored(storage).discord).toEqual({ shortcuts, notifications: true });
    expect(await screen.findByText('Upozornenia z Discordu sú zapnuté')).toBeDefined();

    toggle(NOTIFICATIONS);
    await waitFor(() => {
      expect(checked()).toBe('false');
    });
    expect(stored(storage).discord).toEqual({ shortcuts, notifications: false });
  });

  it('adds a discord shortcut from a pasted link and removes it', async () => {
    const { storage } = await renderSources({ features: { discord: true } });
    openSettings('discord');
    await screen.findByRole('form', { name: 'Pridať skratku na Discord' });

    click('Pridať skratku');
    expect(screen.getByText('Zadaj názov s najviac 100 znakmi')).toBeDefined();
    type('Odkaz alebo ID servera', `https://discord.com/channels/${SERVER}/${CHANNEL}`);
    expect(screen.getByLabelText('Odkaz alebo ID servera')).toHaveProperty('value', SERVER);
    expect(screen.getByLabelText('ID kanála (nepovinné)')).toHaveProperty('value', CHANNEL);
    type('Názov', 'Komunita');
    click('Pridať skratku');

    expect(await screen.findByRole('button', { name: 'Odstrániť Komunita' })).toBeDefined();
    expect(stored(storage).discord.shortcuts).toMatchObject([
      { serverId: SERVER, channelId: CHANNEL, label: 'Komunita' },
    ]);
    type('Odkaz alebo ID servera', `https://discord.com/channels/${SERVER}/${CHANNEL}`);
    type('Názov', 'Znova');
    click('Pridať skratku');
    expect(await screen.findByText('Túto skratku už máš')).toBeDefined();

    click('Odstrániť Komunita');
    await waitFor(() => {
      expect(stored(storage).discord.shortcuts).toEqual([]);
    });
  });
});
