import { type DeviceSettingsStore, streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import { withReadableFailure } from '../bridge-failure';
import type { DiscordLaunch, DiscordLaunchChanged } from '../discord-launch';
import { requireDiscord } from '../discord-visibility';
import type { DiscordChecks } from './discord-checks';

const MAX_BUFFERED_EVENTS = 1;

export interface DiscordCheckHandlerDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get'>;
  readonly checks: Pick<DiscordChecks, 'list'>;
  readonly launch: Pick<DiscordLaunch, 'changes'>;
}

export const createDiscordCheckHandlers = ({
  checks,
  deviceSettings,
}: DiscordCheckHandlerDeps): IpcInvokeHandlers => ({
  'local.discordChecks.list': async () => {
    await requireDiscord(deviceSettings);
    return withReadableFailure(() => checks.list());
  },
});

async function* followChecks(
  { deviceSettings, launch }: DiscordCheckHandlerDeps,
  signal: AbortSignal,
): AsyncGenerator<DiscordLaunchChanged> {
  await requireDiscord(deviceSettings);
  yield* streamHub(launch.changes, signal, MAX_BUFFERED_EVENTS, () => [{ type: 'changed' }]);
}

export const createDiscordCheckStreamHandlers = (
  deps: DiscordCheckHandlerDeps,
): IpcStreamHandlers => ({
  'local.discordChecks.changes': (_input, signal) => followChecks(deps, signal),
});
