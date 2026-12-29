// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  DiscordLaunchBridgeStub,
  foundApplication,
  OWNER_ID,
} from './support/discord-launch-bridge';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const OTHER_OWNER_ID = '100000000000000003';
const STARTS_EMPTY = /História a predvolený model z terminálu sa neprenesú/;

const takeOver = async (found: Parameters<typeof foundApplication>[0]) => {
  const discord = new DiscordLaunchBridgeStub();
  discord.state = { ...discord.state, canTakeOver: true };
  discord.verification = foundApplication({ source: 'terminal', knownOwnerId: OWNER_ID, ...found });
  renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, launcher: true });
  fireEvent.click(await screen.findByRole('button', { name: 'Prevziať nastavenie' }));
  await screen.findByRole('region', { name: 'Aplikácia Môj most' });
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
});
