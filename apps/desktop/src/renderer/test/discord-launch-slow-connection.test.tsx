// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SLOW_AFTER_MS } from '../src/features/discord-launch/use-slow-connection';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  DiscordLaunchBridgeStub,
  savedApplication,
  service,
  signedIn,
} from './support/discord-launch-bridge';
import { NOW, renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

describe('a Discord service that cannot connect', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('says what to check when connecting takes longer than usual', async () => {
    const discord = new DiscordLaunchBridgeStub();
    discord.state = { ...discord.state, application: savedApplication, connection: signedIn };
    renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, launcher: true });
    await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' });
    const connectingFor = (elapsedMs: number) => {
      const connectingSince = new Date(NOW.getTime() - elapsedMs).toISOString();
      act(() => {
        discord.change({ service: service({ state: 'connecting', connectingSince }) });
      });
    };
    const slow = /Trvá to dlhšie než zvyčajne\. Skontroluj internet, VPN a firewall\./;

    connectingFor(0);
    expect(await screen.findByText('Služba sa pripája k Discordu.')).toBeDefined();
    connectingFor(SLOW_AFTER_MS - 100);
    expect(await screen.findByText(slow)).toBeDefined();

    act(() => {
      discord.change({ service: service({ state: 'running' }) });
    });
    await waitFor(() => {
      expect(screen.queryByText(slow)).toBeNull();
    });
  });
});
