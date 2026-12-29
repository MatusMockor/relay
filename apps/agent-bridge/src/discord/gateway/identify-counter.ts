import type { Clock } from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import { backoffDelay, type BackoffPolicy } from './backoff';
import {
  countIdentify,
  type IdentifyWindow,
  type IdentifyWindowRepository,
} from './identify-window';
import { pause } from './pause';

export interface IdentifyCounterOptions {
  applicationId: string;
  windows: IdentifyWindowRepository;
  clock: Clock;
  log: DiscordLog;
  backoff: BackoffPolicy;
}

export class IdentifyCounter {
  private isLoaded = false;
  private stored: IdentifyWindow | null = null;

  constructor(private readonly options: IdentifyCounterOptions) {}

  get window(): IdentifyWindow | null {
    return this.stored;
  }

  async load(signal: AbortSignal): Promise<void> {
    if (this.isLoaded) {
      return;
    }
    const { applicationId, windows } = this.options;
    await this.untilDone(signal, async () => {
      this.stored = await windows.find(applicationId);
      this.isLoaded = true;
    });
  }

  async reserve(signal: AbortSignal): Promise<void> {
    const { applicationId, clock, windows } = this.options;
    await this.load(signal);
    await this.untilDone(signal, async () => {
      const next = countIdentify(this.stored, clock.now().getTime());
      await windows.save(applicationId, next, signal);
      this.stored = next;
    });
  }

  private async untilDone(signal: AbortSignal, work: () => Promise<void>): Promise<void> {
    for (let attempt = 0; !signal.aborted; attempt += 1) {
      try {
        await work();
        return;
      } catch (error) {
        this.report(error, signal);
      }
      await pause(backoffDelay(this.options.backoff, attempt), signal);
    }
  }

  private report(error: unknown, signal: AbortSignal): void {
    if (signal.aborted) {
      return;
    }
    this.options.log.write({
      event: 'persistence-failed',
      step: 'identify-count',
      failure: summarizeFailure(error),
    });
  }
}
