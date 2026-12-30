import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { LauncherModelDesk } from '../launcher/launcher-models';
import type { VisibilityGuard } from '../visibility/visibility-guard';
import { withReadableFailure } from './bridge-failure';
import type { DiscordLaunch } from './discord-launch';
import type { ServiceDoctor } from './service-doctor';
import type { ApplicationDesk } from './setup/application-desk';

const MAX_BUFFERED_EVENTS = 1;

export interface DiscordLaunchHandlerDeps {
  readonly visibility: Pick<VisibilityGuard, 'assertVisible' | 'stream'>;
  readonly launch: DiscordLaunch;
  readonly applications: Pick<ApplicationDesk, 'verify'>;
  readonly doctor: Pick<ServiceDoctor, 'run'>;
  readonly models: Pick<LauncherModelDesk, 'offered' | 'defaultModel' | 'setDefaultModel'>;
}

export const createDiscordLaunchHandlers = (deps: DiscordLaunchHandlerDeps): IpcInvokeHandlers => {
  const { applications, doctor, launch, models, visibility } = deps;
  const whenEnabled =
    <Input, Output>(handle: (input: Input) => Promise<Output>) =>
    async (input: Input): Promise<Output> => {
      await visibility.assertVisible();
      return withReadableFailure(() => handle(input));
    };
  return {
    'local.discordLaunch.state': whenEnabled(() => launch.state()),
    'local.discordLaunch.verify': whenEnabled((input) => applications.verify(input)),
    'local.discordLaunch.save': whenEnabled((input) => launch.save(input)),
    'local.discordLaunch.registerCommands': whenEnabled(() => launch.registerCommands()),
    'local.discordLaunch.signIn': (input) => withReadableFailure(() => launch.signIn(input)),
    'local.discordLaunch.cancelSignIn': () => {
      launch.cancelSignIn();
      return { ok: true };
    },
    'local.discordLaunch.signOut': whenEnabled(() => launch.signOut()),
    'local.discordLaunch.setEnabled': whenEnabled(({ enabled }) => launch.setEnabled(enabled)),
    'local.discordLaunch.restart': whenEnabled(() => launch.restart()),
    'local.discordLaunch.doctor': whenEnabled(() => doctor.run()),
    'local.discordLaunch.models': whenEnabled(() => models.offered()),
    'local.discordLaunch.defaultModel': whenEnabled(() => models.defaultModel()),
    'local.discordLaunch.setDefaultModel': whenEnabled((input) => models.setDefaultModel(input)),
  };
};

export const createDiscordLaunchStreamHandlers = ({
  launch,
  visibility,
}: DiscordLaunchHandlerDeps): IpcStreamHandlers => ({
  'local.discordLaunch.changes': (_input, signal) =>
    visibility.stream(signal, (open) =>
      streamHub(launch.changes, open, MAX_BUFFERED_EVENTS, () => [{ type: 'changed' }]),
    ),
});
