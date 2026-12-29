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
import type { DiscordSettingsStore } from './setup/discord-settings-store';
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
  { lastProblem, phase, retryAt, waitsUntil }: ServiceStatus,
  { state }: LauncherConnection,
): DiscordLaunchService => {
  const isUp = phase === 'connecting' || phase === 'running';
  return {
    state: isUp && NEEDS_SIGN_IN.includes(state) ? 'sign-in-required' : STATES[phase],
    waitsUntil,
    retryAt,
    lastProblem,
  };
};

export class LaunchOverview {
  constructor(private readonly deps: LaunchOverviewDeps) {}

  async read(): Promise<DiscordLaunchState> {
    const { connections, defaultServerUrl, preferences, supervisor, takeover } = this.deps;
    const { enabled, registeredApplicationId } = await preferences.load();
    const connection = await connections.current();
    return {
      application: await this.application(registeredApplicationId),
      connection,
      defaultServerUrl,
      enabled,
      service: describeService(supervisor.status, connection),
      canTakeOver: await takeover.isOffered(),
    };
  }

  private async application(registeredId: string | null): Promise<DiscordLaunchApplication | null> {
    const settings = await this.deps.settings.load();
    if (settings === null) {
      return null;
    }
    const { applicationId: id, applicationName: name, ownerId } = settings;
    return {
      id,
      name,
      ownerId,
      installUrl: installLink(id),
      commandsRegistered: registeredId === id,
    };
  }
}
