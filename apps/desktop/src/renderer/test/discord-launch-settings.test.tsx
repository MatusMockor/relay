// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  agent,
  DiscordLaunchBridgeStub,
  savedApplication,
  SERVER_URL,
  service,
  signedIn,
} from './support/discord-launch-bridge';
import { fill, press } from './support/discord-launch-forms';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

describe('launching from Discord in the settings', () => {
  let discord: DiscordLaunchBridgeStub;

  const open = (): string[] => renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge });

  beforeEach(() => {
    resetStores();
    discord = new DiscordLaunchBridgeStub();
  });
  afterEach(resetStores);

  it('says when the commands do not answer and stays off until an application is saved', async () => {
    open();
    const toggle = await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' });

    expect(toggle).toHaveProperty('disabled', true);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(
      screen.getByText(/Keď ho zavrieš alebo počítač spí, príkazy v Discorde neodpovedajú/),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Zaregistrovať príkazy' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /Povoliť úpravy/ })).toBeNull();
  });

  it('is not offered while T3 Code is hidden', async () => {
    renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, hiddenSources: ['t3'] });

    expect(await screen.findByText(/Zdroj je skrytý/)).toBeDefined();
    expect(discord.calls).toEqual([]);
  });

  it('switches the service on and shows its state and last error as they change', async () => {
    discord.state = { ...discord.state, application: savedApplication, connection: signedIn };
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' }));
    await waitFor(() => {
      expect(discord.sent('setEnabled')).toEqual([{ enabled: true }]);
    });
    const states = [
      ['running', 'Beží'],
      ['connecting', 'Pripája sa'],
      ['waiting-limit', 'Čaká na denný limit'],
      ['sign-in-required', 'Treba nové prihlásenie'],
    ] as const;
    for (const [state, text] of states) {
      act(() => {
        discord.change({ service: service({ state }) });
      });
      expect(await screen.findByText(text)).toBeDefined();
    }
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();

    const lastProblem = { at: '2026-12-29T10:00:00.000Z', message: 'Discord token odmietol.' };
    act(() => {
      discord.change({ service: service({ state: 'error', lastProblem }) });
    });
    expect(await screen.findByText(/Discord token odmietol\./)).toBeDefined();
    press('Skúsiť znova');
    await waitFor(() => {
      expect(discord.sent('restart')).toHaveLength(1);
    });
  });

  it('shows the result of the check and a failed one', async () => {
    discord.checks = [
      { name: 'Discord', status: 'ok', detail: 'token platí' },
      { name: 'Stroje', status: 'failed', detail: 'T3 Code neodpovedá' },
    ];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Skontrolovať' }));
    const list = await screen.findByRole('list', { name: 'Výsledok kontroly' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText(/T3 Code neodpovedá/)).toBeDefined();

    discord.failure = 'Službu sa nepodarilo pripraviť.';
    press('Skontrolovať');
    expect((await screen.findByRole('alert')).textContent).toBe('Službu sa nepodarilo pripraviť.');
    expect(screen.queryByRole('list', { name: 'Výsledok kontroly' })).toBeNull();
  });

  it('signs in with a pairing code and offers the live models', async () => {
    discord.agents = [agent('a'), agent('b')];
    discord.state = { ...discord.state, application: savedApplication };
    open();
    const form = await screen.findByRole('form', { name: 'Prihlásenie do T3 Code' });
    expect(within(form).getByLabelText('Adresa T3 servera')).toHaveProperty('value', SERVER_URL);
    fill('Párovací kód', 'PAIR-1234');
    press('Prihlásiť', form);

    expect(await screen.findByText(/Agent môže len čítať a navrhovať/)).toBeDefined();
    expect(discord.sent('signIn')).toEqual([{ serverUrl: SERVER_URL, pairingCode: 'PAIR-1234' }]);
    const provider = await screen.findByLabelText('Agent');
    await waitFor(() => {
      expect(within(provider).getByRole('option', { name: 'Pracovný agent' })).toBeDefined();
    });
    fireEvent.change(provider, { target: { value: 'agent-1' } });
    await waitFor(() => {
      expect(discord.sent('setDefaultModel')).toMatchObject([
        { instanceId: 'agent-1', model: 'a' },
      ]);
    });
  });

  it('stays closed and reads nothing while Discord is hidden', async () => {
    renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, hiddenSources: ['discord'] });

    expect(await screen.findByRole('button', { name: 'Zobraziť Discord' })).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Zobraziť T3 Code' })).toBeNull();
    });
    expect(discord.calls).toEqual([]);
  });
});
