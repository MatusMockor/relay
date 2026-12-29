import { type CachedAgentDirectory, type T3SessionService } from '@relay/agent-launch';
import { type DiscordBridge, GatewayFatalError } from '../discord';
import { summarizeFailure } from '../discord/log';
import type { BridgeLog } from '../logging';
import type { BridgeDatabase } from '../persistence';
import type { StopCause } from './stop-request';

export interface BridgeAppParts {
  readonly sessions: Pick<T3SessionService, 'status'>;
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
      await this.reportSession();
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

  private async reportSession(): Promise<void> {
    const { sessions, log } = this.parts;
    try {
      const { state } = await sessions.status();
      log.write({ event: 't3-session', state });
    } catch (error) {
      log.write({ event: 't3-session-unreadable', failure: summarizeFailure(error) });
    }
  }

  private async shutDown(): Promise<void> {
    this.parts.directory.stop();
    try {
      await this.parts.discord.stop();
    } finally {
      this.parts.database.close();
    }
  }
}
