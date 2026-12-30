// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  DiscordLaunchBridgeStub,
  foundApplication,
  OWNER_ID,
  savedApplication,
  SERVER_URL,
} from './support/discord-launch-bridge';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const OTHER_OWNER_ID = '100000000000000003';
const STARTS_EMPTY = /História a predvolený model z terminálu sa neprenesú/;

const TERMINAL_URL = 'https://t3-terminal.example.test/mcp';
const ADDRESS = 'Adresa T3 servera';

const takeOver = async (found: Parameters<typeof foundApplication>[0]) => {
  const discord = new DiscordLaunchBridgeStub();
  discord.state = { ...discord.state, canTakeOver: true };
  discord.verification = foundApplication({ source: 'terminal', knownOwnerId: OWNER_ID, ...found });
  renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge });
  fireEvent.click(await screen.findByRole('button', { name: 'Prevziať nastavenie' }));
  await screen.findByRole('region', { name: 'Aplikácia Môj most' });
  return discord;
};

const adoptTerminalServer = (discord: DiscordLaunchBridgeStub) => {
  act(() => {
    discord.change({ application: savedApplication, defaultServerUrl: TERMINAL_URL });
  });
  return screen.findByRole('button', { name: 'Zmeniť token' });
};

const enterOwner = (value: string) => {
  fireEvent.change(screen.getByLabelText('Tvoje ID používateľa'), { target: { value } });
};

describe('taking over the terminal setup for somebody else', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('says that the history stays behind once another owner is entered', async () => {
    await takeOver({ owner: { kind: 'team', name: 'Tím Jana' }, historyOwnerId: OWNER_ID });
    expect(screen.queryByText(STARTS_EMPTY)).toBeNull();

    enterOwner(OTHER_OWNER_ID);
    expect(screen.getByText(STARTS_EMPTY)).toBeDefined();
    enterOwner(OWNER_ID);
    expect(screen.queryByText(STARTS_EMPTY)).toBeNull();
  });

  it('says it at once when the history belongs to another application', async () => {
    await takeOver({ historyOwnerId: null });

    expect(screen.getByText(STARTS_EMPTY)).toBeDefined();
  });

  it('says nothing when the history can be taken over', async () => {
    await takeOver({ historyOwnerId: OWNER_ID });

    expect(screen.queryByText(STARTS_EMPTY)).toBeNull();
  });

  it('signs in to the server of the terminal once its setup is taken over', async () => {
    const discord = await takeOver({ historyOwnerId: OWNER_ID });
    expect(screen.getByLabelText(ADDRESS)).toHaveProperty('value', SERVER_URL);

    await adoptTerminalServer(discord);

    expect(screen.getByLabelText(ADDRESS)).toHaveProperty('value', TERMINAL_URL);
    fireEvent.change(screen.getByLabelText('Párovací kód'), { target: { value: 'PAIR-1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prihlásiť' }));
    await waitFor(() => {
      expect(discord.sent('signIn')).toEqual([
        { serverUrl: TERMINAL_URL, pairingCode: 'PAIR-1234' },
      ]);
    });
  });

  it('forgets a code typed for the server that was offered before', async () => {
    const discord = await takeOver({ historyOwnerId: OWNER_ID });
    const code = screen.getByLabelText('Párovací kód');
    fireEvent.change(code, { target: { value: 'PAIR-1234' } });

    await adoptTerminalServer(discord);

    expect(screen.getByLabelText(ADDRESS)).toHaveProperty('value', TERMINAL_URL);
    expect(code).toHaveProperty('value', '');
    fireEvent.click(screen.getByRole('button', { name: 'Prihlásiť' }));
    expect(screen.getByText('Zadaj párovací kód.')).toBeDefined();
    expect(discord.sent('signIn')).toEqual([]);
  });

  it('keeps the server address the owner typed', async () => {
    const typed = 'https://t3-typed.example.test/mcp';
    const discord = await takeOver({ historyOwnerId: OWNER_ID });
    fireEvent.change(screen.getByLabelText(ADDRESS), { target: { value: typed } });
    fireEvent.change(screen.getByLabelText('Párovací kód'), { target: { value: 'PAIR-1234' } });

    await adoptTerminalServer(discord);

    expect(screen.getByLabelText(ADDRESS)).toHaveProperty('value', typed);
    expect(screen.getByLabelText('Párovací kód')).toHaveProperty('value', 'PAIR-1234');
  });
});
