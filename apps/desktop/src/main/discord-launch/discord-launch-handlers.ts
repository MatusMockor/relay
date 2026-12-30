import { ForbiddenError } from '@relay/engine';
import { type DeviceSettingsStore, streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import { isLauncherEnabled } from '@relay/shared/domain';
import { LAUNCHER_HIDDEN_MESSAGE } from '../launcher/launcher-handlers';
import type { LauncherModelDesk } from '../launcher/launcher-models';
import { withReadableFailure } from './bridge-failure';
import { requireDiscord } from './discord-visibility';
import type { DiscordLaunch, DiscordLaunchChanged } from './discord-launch';
import type { ServiceDoctor } from './service-doctor';
import type { ApplicationDesk } from './setup/application-desk';

const MAX_BUFFERED_EVENTS = 1;

export interface DiscordLaunchHandlerDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get'>;
  readonly launch: DiscordLaunch;
  readonly applications: Pick<ApplicationDesk, 'verify'>;
  readonly doctor: Pick<ServiceDoctor, 'run'>;
  readonly models: Pick<LauncherModelDesk, 'offered' | 'defaultModel' | 'setDefaultModel'>;
}

const requireLaunching = async (
  deviceSettings: DiscordLaunchHandlerDeps['deviceSettings'],
): Promise<void> => {
  await requireDiscord(deviceSettings);
  if (!isLauncherEnabled(await deviceSettings.get())) {
    throw new ForbiddenError(LAUNCHER_HIDDEN_MESSAGE);
  }
};

export const createDiscordLaunchHandlers = (deps: DiscordLaunchHandlerDeps): IpcInvokeHandlers => {
  const { applications, deviceSettings, doctor, launch, models } = deps;
  const whenEnabled =
    <Input, Output>(handle: (input: Input) => Promise<Output>) =>
    async (input: Input): Promise<Output> => {
      await requireLaunching(deviceSettings);
      return withReadableFailure(() => handle(input));
    };
  return {
    'local.discordLaunch.state': whenEnabled(() => launch.state()),
    'local.discordLaunch.verify': whenEnabled((input) => applications.verify(input)),
    'local.discordLaunch.save': whenEnabled((input) => launch.save(input)),
    'local.discordLaunch.registerCommands': whenEnabled(() => launch.registerCommands()),
    'local.discordLaunch.signIn': whenEnabled((input) => launch.signIn(input)),
    'local.discordLaunch.signOut': whenEnabled(() => launch.signOut()),
    'local.discordLaunch.setEnabled': whenEnabled(({ enabled }) => launch.setEnabled(enabled)),
    'local.discordLaunch.restart': whenEnabled(() => launch.restart()),
    'local.discordLaunch.doctor': whenEnabled(() => doctor.run()),
    'local.discordLaunch.models': whenEnabled(() => models.offered()),
    'local.discordLaunch.defaultModel': whenEnabled(() => models.defaultModel()),
    'local.discordLaunch.setDefaultModel': whenEnabled((input) => models.setDefaultModel(input)),
  };
};

async function* followChanges(
  { deviceSettings, launch }: DiscordLaunchHandlerDeps,
  signal: AbortSignal,
): AsyncGenerator<DiscordLaunchChanged> {
  await requireLaunching(deviceSettings);
  yield* streamHub(launch.changes, signal, MAX_BUFFERED_EVENTS, () => [{ type: 'changed' }]);
}

export const createDiscordLaunchStreamHandlers = (
  deps: DiscordLaunchHandlerDeps,
): IpcStreamHandlers => ({
  'local.discordLaunch.changes': (_input, signal) => followChanges(deps, signal),
});
