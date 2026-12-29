import { isDeepStrictEqual } from 'node:util';
import {
  acquireInstanceLock,
  type BridgeConfig,
  importBridgeDatabase,
  type TerminalSetup,
} from '@relay/discord-bridge';
import { ConflictError } from '@relay/engine';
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
    await this.whileStopped([config.dataDir], () => Promise.resolve());
    return config;
  }

  async complete(verified: BridgeConfig, saveSettings: () => Promise<void>): Promise<void> {
    const { dataDir, migrationsFolder } = this.deps;
    await this.whileStopped([verified.dataDir, dataDir], async () => {
      await this.refuseChanged(verified);
      const from = verified.dataDir;
      const imported = await importBridgeDatabase({ from, to: dataDir, migrationsFolder });
      try {
        await saveSettings();
      } catch (error) {
        await imported.undo();
        throw error;
      }
    });
    await this.rememberAddress(verified.t3McpUrl);
  }

  private async refuseChanged(verified: BridgeConfig): Promise<void> {
    if (!isDeepStrictEqual(await this.deps.terminal.load(), verified)) {
      throw new ConflictError('Nastavenie z terminálu sa od overenia zmenilo. Over ho znova.');
    }
  }

  private async rememberAddress(address: string): Promise<void> {
    const { connections } = this.deps;
    const serverUrl = LauncherServerUrlSchema.safeParse(address);
    if (serverUrl.success && (await connections.load()) === null) {
      await connections.sessionsOf(serverUrl.data).clear();
    }
  }

  private async whileStopped(
    directories: readonly string[],
    work: () => Promise<void>,
  ): Promise<void> {
    const lock = await acquireInstanceLock(directories);
    try {
      await work();
    } finally {
      lock.release();
    }
  }
}
