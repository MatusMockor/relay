import type { DeviceSettings, DiscordShortcut } from '@relay/shared';
import { DiscordHome } from '../../src/features/discord-home/DiscordHome';
import { CHANNEL, SERVER } from './discord-checks';
import type { DiscordHomeBridgeStub } from './discord-home-bridge';
import { savedApplication, service, signedIn } from './discord-launch-bridge';
import { renderAgents } from './render-agents';

export const FIXES: DiscordShortcut = {
  id: 'fixes',
  serverId: SERVER,
  channelId: CHANNEL,
  label: 'Vývojári - opravy',
};

export const COMMUNITY: DiscordShortcut = {
  id: 'community',
  serverId: '123456789012345679',
  channelId: null,
  label: 'Komunita',
};

export interface OpenHomeOptions {
  readonly shortcuts?: readonly DiscordShortcut[];
  readonly hiddenSources?: DeviceSettings['hiddenSources'];
}

export const openHome = (
  stub: DiscordHomeBridgeStub | null,
  { hiddenSources = [], shortcuts = [] }: OpenHomeOptions = {},
): string[] =>
  renderAgents(<DiscordHome />, {
    bridge: stub?.bridge ?? null,
    hiddenSources,
    discord: { shortcuts: [...shortcuts], notifications: false },
  });

export const runService = ({ launch }: DiscordHomeBridgeStub): void => {
  launch.state = {
    ...launch.state,
    application: { ...savedApplication, commandsRegistered: true },
    connection: signedIn,
    enabled: true,
    service: service({ state: 'running' }),
  };
};
