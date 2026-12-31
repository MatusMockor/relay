import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useLauncherVisible, useSourceVisible } from '../../data/hooks/use-source-visibility';
import type { DiscordLaunchClient } from '../discord-launch/discord-launch-client';
import {
  useDiscordLaunchClient,
  useDiscordLaunchState,
} from '../discord-launch/use-discord-launch';
import { DiscordPage } from './DiscordPage';
import type { LaunchSetup } from './launch-setup';

const BROWSER: LaunchSetup = { kind: 'browser' };
const HIDDEN: LaunchSetup = { kind: 'hidden' };

function DesktopHome({ client }: { readonly client: DiscordLaunchClient }) {
  const { data, error } = useDiscordLaunchState(client);
  if (data !== undefined) {
    return <DiscordPage launch={{ kind: 'ready', client, state: data }} />;
  }
  return <DiscordPage launch={error === null ? { kind: 'loading' } : { kind: 'failed', error }} />;
}

export function DiscordHome() {
  const client = useDiscordLaunchClient();
  const launcher = useLauncherVisible();
  const visible = useSourceVisible('discord');
  const { isPending } = useDeviceSettings();
  if (isPending || !visible) {
    return <div className="a-list" role="region" aria-label="Discord" aria-busy="true" />;
  }
  if (client === null) {
    return <DiscordPage launch={BROWSER} />;
  }
  return launcher ? <DesktopHome client={client} /> : <DiscordPage launch={HIDDEN} />;
}
