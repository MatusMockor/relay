import type { CachedAgentDirectory } from '@relay/agent-launch';
import { type DiscordBridge, GatewayFatalError } from '../discord';
import type { BridgeLog } from '../logging';
import type { BridgeDatabase } from '../persistence';
import type { SessionWatch } from './session-watch';
import type { StopCause } from './stop-request';

export interface BridgeAppParts {
  readonly sessionWatch: Pick<SessionWatch, 'start' | 'stop'>;
  readonly directory: Pick<CachedAgentDirectory, 'start' | 'stop'>;
  readonly discord: DiscordBridge;
  readonly database: Pick<BridgeDatabase, 'close'>;
  readonly log: BridgeLog;
}

export class BridgeApp {
  constructor(private readonly parts: BridgeAppParts) {}

  async run(stopRequested: Promise<StopCause>): Promise<StopCause> {
    const { log } = this.parts;
    log.write({ event: 'bridge-starting' });
    try {
      await this.parts.sessionWatch.start();
      this.parts.directory.start();
      const cause = await Promise.race([stopRequested, this.connect(stopRequested)]);
      log.write({ event: 'bridge-stopping', reason: cause.reason });
      return cause;
    } finally {
      await this.shutDown();
      log.write({ event: 'bridge-stopped' });
    }
  }

  private async connect(stopRequested: Promise<StopCause>): Promise<StopCause> {
    try {
      await this.parts.discord.start();
    } catch (error) {
      if (!(error instanceof GatewayFatalError)) {
        throw error;
      }
      return { reason: error.reason, isFatal: true };
    }
    return stopRequested;
  }

  private async shutDown(): Promise<void> {
    this.parts.sessionWatch.stop();
    this.parts.directory.stop();
    try {
      await this.parts.discord.stop();
    } finally {
      this.parts.database.close();
    }
  }
}
