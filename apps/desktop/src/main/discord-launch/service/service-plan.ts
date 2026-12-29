import type { TerminalSetup } from '@relay/discord-bridge';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import type { T3ConnectionStore } from '../../launcher/t3/t3-connection-store';
import type { StartCommand } from '../process/service-supervisor';
import type { DiscordSettingsStore } from '../setup/discord-settings-store';
import type { LaunchPreferencesStore } from '../setup/launch-preferences';

export interface ServicePlannerDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get'>;
  readonly preferences: Pick<LaunchPreferencesStore, 'load'>;
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly connections: Pick<T3ConnectionStore, 'load'>;
  readonly terminal: Pick<TerminalSetup, 'dataDir'>;
  readonly defaultServerUrl: string;
  readonly dataDir: string;
  readonly migrationsFolder: string;
  readonly discordApiUrl: string | null;
}

export class ServicePlanner {
  constructor(private readonly deps: ServicePlannerDeps) {}

  async isWanted(): Promise<boolean> {
    const [{ features }, { enabled }] = await Promise.all([
      this.deps.deviceSettings.get(),
      this.deps.preferences.load(),
    ]);
    return features.launcher && enabled;
  }

  async startCommand(): Promise<StartCommand | null> {
    const settings = await this.deps.settings.load();
    if (settings === null) {
      return null;
    }
    const { applicationName: _applicationName, terminalDataDir, ...identity } = settings;
    const connection = await this.deps.connections.load();
    const { dataDir, defaultServerUrl, discordApiUrl, migrationsFolder, terminal } = this.deps;
    const currentTerminalDir = await terminal.dataDir();
    return {
      type: 'start',
      settings: {
        ...identity,
        t3McpUrl: connection?.mcpUrl ?? defaultServerUrl,
        dataDir,
        sharedDir: terminalDataDir ?? currentTerminalDir,
        lockedDirs: [currentTerminalDir],
        migrationsFolder,
        discordApiUrl,
      },
      t3Session: connection?.session ?? null,
    };
  }
}
