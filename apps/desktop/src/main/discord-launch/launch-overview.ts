import { installLink } from '@relay/discord-bridge';
import type {
  DiscordLaunchApplication,
  DiscordLaunchService,
  DiscordLaunchServiceState,
  DiscordLaunchState,
  LauncherConnection,
} from '@relay/shared/domain';
import type { LauncherConnections } from '../launcher/launcher-connections';
import type { ServicePhase, ServiceStatus } from './process/service-status';
import type { ServiceSupervisor } from './process/service-supervisor';
import type { DiscordSettings, DiscordSettingsStore } from './setup/discord-settings-store';
import type { LaunchPreferencesStore } from './setup/launch-preferences';
import type { TerminalTakeover } from './setup/terminal-takeover';

export interface LaunchOverviewDeps {
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly preferences: Pick<LaunchPreferencesStore, 'load'>;
  readonly connections: Pick<LauncherConnections, 'current'>;
  readonly supervisor: Pick<ServiceSupervisor, 'status'>;
  readonly takeover: Pick<TerminalTakeover, 'isOffered'>;
  readonly defaultServerUrl: string;
}

const STATES: Readonly<Record<ServicePhase, DiscordLaunchServiceState>> = {
  off: 'off',
  stopping: 'stopping',
  connecting: 'connecting',
  running: 'running',
  'waiting-limit': 'waiting-limit',
  failed: 'error',
};

const NEEDS_SIGN_IN: readonly LauncherConnection['state'][] = ['missing', 'expired'];

const describeService = (
  { connectingSince, lastProblem, phase, retryAt, waitsUntil }: ServiceStatus,
  { state }: LauncherConnection,
): DiscordLaunchService => {
  const isUp = phase === 'connecting' || phase === 'running';
  return {
    state: isUp && NEEDS_SIGN_IN.includes(state) ? 'sign-in-required' : STATES[phase],
    waitsUntil,
    retryAt,
    connectingSince,
    lastProblem,
  };
};

const describeApplication = (
  { applicationId: id, applicationName: name, ownerId }: DiscordSettings,
  registeredId: string | null,
): DiscordLaunchApplication => ({
  id,
  name,
  ownerId,
  installUrl: installLink(id),
  commandsRegistered: registeredId === id,
});

export class LaunchOverview {
  constructor(private readonly deps: LaunchOverviewDeps) {}

  async isSetUp(): Promise<boolean> {
    return (await this.deps.settings.load()) !== null;
  }

  async read(): Promise<DiscordLaunchState> {
    const { connections, defaultServerUrl, preferences, supervisor, takeover } = this.deps;
    const { enabled, registeredApplicationId } = await preferences.load();
    const connection = await connections.current();
    const settings = await this.deps.settings.load();
    return {
      application: settings && describeApplication(settings, registeredApplicationId),
      connection,
      defaultServerUrl: settings?.t3ServerUrl ?? defaultServerUrl,
      enabled,
      service: describeService(supervisor.status, connection),
      canTakeOver: await takeover.isOffered(),
    };
  }
}
