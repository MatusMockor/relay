import type { IIdentifyThrottler, WebSocketManager } from '@discordjs/ws';
import { summarizeFailure } from '../log';
import { IdentifyCounter, type IdentifyCounterOptions } from './identify-counter';
import { identifyBlockedUntil, toIdentifyReport, type IdentifyReport } from './identify-window';
import { never } from './never';
import { pause } from './pause';

export type GatewayInformationSource = Pick<WebSocketManager, 'fetchGatewayInformation'>;

export interface IdentifyTurnsOptions extends IdentifyCounterOptions {
  stopping: AbortSignal;
}

const MAX_WAIT_MS = 60 * 60 * 1000;

export class IdentifyTurns {
  private report: IdentifyReport | null = null;
  private lastIdentifyAt = Number.NEGATIVE_INFINITY;
  private readonly counter: IdentifyCounter;

  constructor(private readonly options: IdentifyTurnsOptions) {
    this.counter = new IdentifyCounter(options);
  }

  async beforeFirstConnection(source: GatewayInformationSource): Promise<void> {
    await this.refresh(source);
    await this.counter.load(this.options.stopping);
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
    const { backoff, stopping } = this.options;
    const interrupted = AbortSignal.any([stopping, closed]);
    await this.untilAllowed(source, interrupted);
    await pause(this.lastIdentifyAt + backoff.identifySpacingMs - performance.now(), interrupted);
    await this.counter.reserve(interrupted);
    if (stopping.aborted) {
      return never();
    }
    closed.throwIfAborted();
    this.lastIdentifyAt = performance.now();
    this.useReported();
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
    return identifyBlockedUntil({ report: this.report, window: this.counter.window }, nowMs);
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

  private useReported(): void {
    if (this.report !== null) {
      this.report = { ...this.report, remaining: this.report.remaining - 1 };
    }
  }

  private nowMs(): number {
    return this.options.clock.now().getTime();
  }
}
