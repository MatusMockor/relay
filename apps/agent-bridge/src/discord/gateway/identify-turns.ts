import { setTimeout as delay } from 'node:timers/promises';
import type { IIdentifyThrottler, WebSocketManager } from '@discordjs/ws';
import type { Clock } from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import {
  countIdentify,
  identifyBlockedUntil,
  toIdentifyReport,
  type IdentifyReport,
  type IdentifyWindow,
  type IdentifyWindowRepository,
} from './identify-window';
import { never } from './never';

export type GatewayInformationSource = Pick<WebSocketManager, 'fetchGatewayInformation'>;

export interface IdentifyTurnsOptions {
  applicationId: string;
  windows: IdentifyWindowRepository;
  clock: Clock;
  log: DiscordLog;
  stopping: AbortSignal;
  spacingMs: number;
}

const MAX_WAIT_MS = 60 * 60 * 1000;

const pause = async (delayMs: number, signal: AbortSignal): Promise<void> => {
  if (delayMs > 0) {
    await delay(delayMs, undefined, { signal }).catch(() => undefined);
  }
};

export class IdentifyTurns {
  private report: IdentifyReport | null = null;
  private window: IdentifyWindow | null = null;
  private lastIdentifyAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly options: IdentifyTurnsOptions) {}

  async beforeFirstConnection(source: GatewayInformationSource): Promise<void> {
    await this.refresh(source);
    this.window ??= await this.loadWindow();
    await this.untilAllowed(source, this.options.stopping);
  }

  async beforeReconnect(source: GatewayInformationSource): Promise<void> {
    await this.tryRefresh(source);
    await this.untilAllowed(source, this.options.stopping);
  }

  throttler(source: GatewayInformationSource): IIdentifyThrottler {
    return { waitForIdentify: (_shardId, signal) => this.take(source, signal) };
  }

  private async take(source: GatewayInformationSource, closed: AbortSignal): Promise<void> {
    const { stopping, spacingMs } = this.options;
    const interrupted = AbortSignal.any([stopping, closed]);
    await this.untilAllowed(source, interrupted);
    await pause(this.lastIdentifyAt + spacingMs - performance.now(), interrupted);
    if (!interrupted.aborted) {
      this.lastIdentifyAt = performance.now();
      await this.count();
    }
    if (stopping.aborted) {
      return never();
    }
    closed.throwIfAborted();
  }

  private async untilAllowed(source: GatewayInformationSource, signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      const nowMs = this.nowMs();
      const untilMs = this.blockedUntil(nowMs);
      if (untilMs === null) {
        return;
      }
      this.options.log.write({
        event: 'gateway-identify-wait',
        until: new Date(untilMs).toISOString(),
      });
      await pause(Math.min(untilMs - nowMs, MAX_WAIT_MS), signal);
      await this.tryRefresh(source);
    }
  }

  private blockedUntil(nowMs: number): number | null {
    if (this.report === null) {
      return null;
    }
    return identifyBlockedUntil({ report: this.report, window: this.window }, nowMs);
  }

  private async refresh(source: GatewayInformationSource): Promise<void> {
    this.report = toIdentifyReport(await source.fetchGatewayInformation(true), this.nowMs());
  }

  private async tryRefresh(source: GatewayInformationSource): Promise<void> {
    if (this.options.stopping.aborted) {
      return;
    }
    await this.refresh(source).catch((error: unknown) => {
      this.options.log.write({
        event: 'gateway-limit-unknown',
        failure: summarizeFailure(error),
      });
    });
  }

  private async count(): Promise<void> {
    const { applicationId, windows } = this.options;
    this.window = countIdentify(this.window, this.nowMs());
    if (this.report !== null) {
      this.report = { ...this.report, remaining: this.report.remaining - 1 };
    }
    await windows.save(applicationId, this.window).catch(this.reportPersistence);
  }

  private async loadWindow(): Promise<IdentifyWindow | null> {
    const { applicationId, windows } = this.options;
    try {
      return await windows.find(applicationId);
    } catch (error) {
      this.reportPersistence(error);
      return null;
    }
  }

  private readonly reportPersistence = (error: unknown): void => {
    this.options.log.write({
      event: 'persistence-failed',
      step: 'identify-count',
      failure: summarizeFailure(error),
    });
  };

  private nowMs(): number {
    return this.options.clock.now().getTime();
  }
}
