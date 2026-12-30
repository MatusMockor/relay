import { isDeepStrictEqual } from 'node:util';
import {
  acquireInstanceLock,
  type BridgeConfig,
  ConfigurationError,
  copyBridgeDatabase,
  isInside,
  type TerminalSetup,
} from '@relay/discord-bridge';
import { ConflictError } from '@relay/engine';
import { LauncherServerUrlSchema } from '@relay/shared/domain';
import type { DataFolders } from './data-folders';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';
import { type Identity, isSameIdentity } from './settings-writer';

export type TakenSettings = Pick<
  DiscordSettings,
  'dataFolder' | 'replyStyle' | 't3ServerUrl' | 'terminalDataDir'
>;

export interface TerminalTakeoverDeps {
  readonly terminal: TerminalSetup;
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly folders: DataFolders;
  readonly migrationsFolder: string;
  readonly baseDir: string;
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
    await this.refuseOwnData(config);
    await this.whileStopped(config, () => Promise.resolve());
    return config;
  }

  async complete(
    verified: BridgeConfig,
    next: Identity,
    save: (taken: TakenSettings) => Promise<void>,
  ): Promise<void> {
    await this.refuseOwnData(verified);
    await this.whileStopped(verified, async () => {
      await this.refuseChanged(verified);
      if (!isSameIdentity(verified, next)) {
        await save(this.withoutHistory(verified));
        return;
      }
      await this.takeOver(verified, save);
    });
  }

  private withoutHistory({ dataDir }: BridgeConfig): TakenSettings {
    return {
      dataFolder: this.deps.folders.fresh(),
      replyStyle: null,
      t3ServerUrl: null,
      terminalDataDir: dataDir,
    };
  }

  private async takeOver(
    { dataDir, replyStyles, t3McpUrl }: BridgeConfig,
    save: (taken: TakenSettings) => Promise<void>,
  ): Promise<void> {
    const { folders, migrationsFolder } = this.deps;
    const dataFolder = await folders.stage((to) =>
      copyBridgeDatabase({ from: dataDir, to, migrationsFolder }),
    );
    try {
      await save({
        dataFolder,
        replyStyle: replyStyles.discord ?? null,
        t3ServerUrl: LauncherServerUrlSchema.safeParse(t3McpUrl).data ?? null,
        terminalDataDir: dataDir,
      });
    } catch (error) {
      await folders.discard(dataFolder);
      throw error;
    }
    await folders.keep(dataFolder).catch(() => undefined);
  }

  private async refuseOwnData({ dataDir }: BridgeConfig): Promise<void> {
    if (await isInside(this.deps.baseDir, dataDir)) {
      throw new ConfigurationError(
        `Služba z terminálu má údaje v ${dataDir}, kde ich má Relay. Nastav jej v AGENT_BRIDGE_DATA_DIR iný priečinok.`,
      );
    }
  }

  private async refuseChanged(verified: BridgeConfig): Promise<void> {
    if (!isDeepStrictEqual(await this.deps.terminal.load(), verified)) {
      throw new ConflictError('Nastavenie z terminálu sa od overenia zmenilo. Over ho znova.');
    }
  }

  private async whileStopped({ dataDir }: BridgeConfig, work: () => Promise<void>): Promise<void> {
    const lock = await acquireInstanceLock([dataDir]);
    try {
      await work();
    } finally {
      lock.release();
    }
  }
}
