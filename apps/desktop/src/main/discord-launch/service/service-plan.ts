import type { TerminalSetup } from '@relay/discord-bridge';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import { isDiscordLaunchEnabled } from '@relay/shared/domain';
import type { T3ConnectionStore } from '../../launcher/t3/t3-connection-store';
import type { StartCommand } from '../process/service-supervisor';
import type { DataFolders } from '../setup/data-folders';
import type { DiscordSettingsStore } from '../setup/discord-settings-store';
import type { LaunchPreferencesStore } from '../setup/launch-preferences';

export interface ServicePlannerDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get'>;
  readonly preferences: Pick<LaunchPreferencesStore, 'load'>;
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly connections: Pick<T3ConnectionStore, 'load'>;
  readonly terminal: Pick<TerminalSetup, 'dataDir'>;
  readonly defaultServerUrl: string;
  readonly folders: Pick<DataFolders, 'pathOf'>;
  readonly migrationsFolder: string;
  readonly discordApiUrl: string | null;
}

export class ServicePlanner {
  constructor(private readonly deps: ServicePlannerDeps) {}

  async isWanted(): Promise<boolean> {
    const [settings, { enabled }] = await Promise.all([
      this.deps.deviceSettings.get(),
      this.deps.preferences.load(),
    ]);
    return enabled && isDiscordLaunchEnabled(settings);
  }

  async startCommand(): Promise<StartCommand | null> {
    const settings = await this.deps.settings.load();
    if (settings === null) {
      return null;
    }
    const { applicationId, botToken, dataFolder, ownerId, replyStyle, t3ServerUrl } = settings;
    const { terminalDataDir } = settings;
    const connection = await this.deps.connections.load();
    const { defaultServerUrl, discordApiUrl, folders, migrationsFolder, terminal } = this.deps;
    const currentTerminalDir = await terminal.dataDir();
    return {
      type: 'start',
      settings: {
        applicationId,
        ownerId,
        botToken,
        replyStyle,
        t3McpUrl: connection?.mcpUrl ?? t3ServerUrl ?? defaultServerUrl,
        dataDir: folders.pathOf(dataFolder),
        sharedDir: terminalDataDir ?? currentTerminalDir,
        lockedDirs: [currentTerminalDir],
        migrationsFolder,
        discordApiUrl,
      },
      t3Session: connection?.session ?? null,
    };
  }
}
