// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import type { SourceKey } from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEVICE_SETTINGS_KEY } from '../src/platform/BrowserPlatform';
import { CHECKS_STOP_NOTE } from '../src/features/discord-launch/use-hide-note';
import { useToastStore } from '../src/state/toast-store';
import { useUiStore } from '../src/state/ui-store';
import { demoClient } from './features-support';
import { AgentBridgeStub, agentSnapshot } from './support/agent-bridge';
import { runService } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { type HubOptions, renderHub } from './support/hub-app';
import { resetStores } from './support/render-app';

const button = (name: string) => screen.findByRole('button', { name });

const rowOf = async (name: string) => {
  const list = await screen.findByText(name, { selector: '.cn-name b' });
  return within(list.closest('li') ?? document.body);
};

const withoutAccounts = () => ({ ...demoClient(), listAccounts: () => Promise.resolve([]) });

const nothingConnected = (): HubOptions => ({
  agents: new AgentBridgeStub(),
  client: withoutAccounts(),
});

const T3 = {
  mcpUrl: 'https://t3.example.test/mcp',
  webUrl: 'https://t3.example.test',
  machineName: null,
};

const connectedT3 = (): AgentBridgeStub => {
  const agents = new AgentBridgeStub();
  agents.setup = { ...agents.setup, config: { ...agents.setup.config, t3: T3 } };
  agents.setStatus('t3', 'signedIn');
  return agents;
};

describe('the sources page', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('offers every source in its group when nothing is connected', async () => {
    renderHub(nothingConnected());

    await button('Pripojiť T3 Code');
    expect(screen.getByRole('heading', { name: 'Čo chceš sledovať v Relay?' })).toBeDefined();
    expect(
      screen.getAllByRole('button', { name: /^Pripojiť / }).map(({ ariaLabel }) => ariaLabel),
    ).toEqual(
      ['Slack', 'Discord', 'T3 Code', 'Hermes', 'Paperclip', 'Pošta'].map(
        (name) => `Pripojiť ${name}`,
      ),
    );
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Správy',
      'Agenti',
      'Pošta',
    ]);
  });

  it.each([
    ['slack', 'Slack', 'Používateľský token'],
    ['discord', 'Discord', 'Odkaz alebo ID servera'],
    ['t3', 'T3 Code', 'Adresa MCP servera'],
    ['hermes', 'Hermes', 'Adresa'],
    ['paperclip', 'Paperclip', 'Adresa Paperclipu'],
    ['mail', 'Pošta', 'E-mail'],
  ] as const satisfies readonly (readonly [SourceKey, string, string])[])(
    'leads from the button of %s straight to its first field',
    async (_source, name, field) => {
      renderHub(nothingConnected());

      fireEvent.click(await button(`Pripojiť ${name}`));

      const sheet = within(await screen.findByRole('dialog', { name: 'Nastavenia' }));
      const input = await sheet.findByLabelText(field);
      await waitFor(() => {
        expect(document.activeElement).toBe(input);
      });
    },
  );

  it('opens the settings of a connected source without the form of a new one', async () => {
    renderHub({ chat: createDemoChatClient() });

    expect(await (await rowOf('Slack')).findByText('Pripojené')).toBeDefined();
    fireEvent.click(await button('Nastaviť Slack'));

    expect(useUiStore.getState().overlay).toEqual({
      kind: 'settings',
      section: 'messenger',
      adding: false,
    });
  });

  it('tells why a source does not work', async () => {
    const demo = createDemoChatClient();
    const agents = connectedT3();
    agents.overview = [
      agentSnapshot({ source: 't3', status: 'offline', detail: 'Server neodpovedá.' }),
    ];
    renderHub({
      agents,
      chat: {
        ...demo,
        listConnections: async () =>
          (await demo.listConnections()).map((item) =>
            item.id === demoChatIds.acme
              ? { ...item, status: 'error' as const, lastError: 'Token bol zrušený.' }
              : item,
          ),
      },
    });

    expect(
      await (await rowOf('Slack')).findByText('Acme Digital: Token bol zrušený.'),
    ).toBeDefined();
    expect(await screen.findByText('Server neodpovedá.')).toBeDefined();
    expect(await (await rowOf('T3 Code')).findByText('Nedostupné')).toBeDefined();
  });

  it('says that Slack needs the local mode and agents the desktop application', async () => {
    renderHub({ synced: true });

    const slack = await rowOf('Slack');
    expect(
      await slack.findByText('Slack funguje len v lokálnom režime, bez servera.'),
    ).toBeDefined();
    expect(slack.queryByRole('button', { name: 'Pripojiť Slack' })).toBeNull();
    expect(
      await (await rowOf('Hermes')).findByText('Funguje len v aplikácii Relay pre počítač.'),
    ).toBeDefined();
  });

  it('moves a hidden source to its own group and back with the focus', async () => {
    const { storage } = renderHub(nothingConnected());

    fireEvent.click(await button('Skryť Discord'));

    const hidden = within(await screen.findByRole('region', { name: 'Skryté' }));
    const show = hidden.getByRole('button', { name: 'Zobraziť Discord' });
    await waitFor(() => {
      expect(document.activeElement).toBe(show);
    });
    expect(hidden.queryByRole('button', { name: 'Pripojiť Discord' })).toBeNull();
    expect(JSON.parse(storage.data.get(DEVICE_SETTINGS_KEY) ?? '{}')).toMatchObject({
      hiddenSources: ['discord'],
    });

    await waitFor(() => {
      expect(show.getAttribute('aria-disabled')).toBe('false');
    });
    fireEvent.click(show);

    const hide = await button('Skryť Discord');
    await waitFor(() => {
      expect(document.activeElement).toBe(hide);
    });
    expect(screen.queryByRole('region', { name: 'Skryté' })).toBeNull();
  });

  it.each([
    [true, CHECKS_STOP_NOTE],
    [false, undefined],
  ])('tells that checks stop with Discord when the service is on: %s', async (enabled, note) => {
    const stub = new DiscordHomeBridgeStub();
    runService(stub);
    stub.launch.change({ enabled });
    renderHub({ ...nothingConnected(), bridge: stub.bridge });

    fireEvent.click(await button('Skryť Discord'));

    await button('Zobraziť Discord');
    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe(note);
    });
    expect(stub.launch.sent('setEnabled')).toEqual([]);
  });
});
