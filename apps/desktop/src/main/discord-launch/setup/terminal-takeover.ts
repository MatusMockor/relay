import {
  acquireInstanceLock,
  type BridgeConfig,
  copyBridgeDatabase,
  type TerminalSetup,
} from '@relay/discord-bridge';
import { LauncherServerUrlSchema } from '@relay/shared/domain';
import type { T3ConnectionStore } from '../../launcher/t3/t3-connection-store';
import type { DiscordSettingsStore } from './discord-settings-store';

export interface TerminalTakeoverDeps {
  readonly terminal: TerminalSetup;
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly connections: T3ConnectionStore;
  readonly dataDir: string;
  readonly migrationsFolder: string;
}

export class TerminalTakeover {
  constructor(private readonly deps: TerminalTakeoverDeps) {}

  async isOffered(): Promise<boolean> {
    if ((await this.deps.settings.load()) !== null) {
      return false;
    }
    return this.deps.terminal.exists().catch(() => true);
  }

  async read(): Promise<BridgeConfig> {
    const config = await this.deps.terminal.load();
    await this.whileStopped(config, () => Promise.resolve());
    return config;
  }

  async importHistory(): Promise<void> {
    const { connections, dataDir, migrationsFolder, terminal } = this.deps;
    const config = await terminal.load();
    await this.whileStopped(config, () =>
      copyBridgeDatabase({ from: config.dataDir, to: dataDir, migrationsFolder }),
    );
    const serverUrl = LauncherServerUrlSchema.safeParse(config.t3McpUrl);
    if (serverUrl.success && (await connections.load()) === null) {
      await connections.sessionsOf(serverUrl.data).clear();
    }
  }

  private async whileStopped(config: BridgeConfig, work: () => Promise<void>): Promise<void> {
    const lock = await acquireInstanceLock([config.dataDir]);
    try {
      await work();
    } finally {
      lock.release();
    }
  }
}
