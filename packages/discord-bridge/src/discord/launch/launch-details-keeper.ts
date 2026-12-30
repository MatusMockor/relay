import type { Clock } from '@relay/agent-launch';
import type { AcceptedLaunch } from '../draft/launch-draft';
import { type DiscordLog, summarizeFailure } from '../log';
import { detailsOf, LAUNCH_HISTORY_MS, type LaunchDetailsRepository } from './launch-details';

const PRUNE_EVERY_MS = 60 * 60 * 1_000;

export interface LaunchDetailsKeeperOptions {
  readonly details: LaunchDetailsRepository;
  readonly clock: Clock;
  readonly log: DiscordLog;
  readonly pruneEveryMs?: number | undefined;
}

export class LaunchDetailsKeeper {
  private readonly launching = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: LaunchDetailsKeeperOptions) {}

  async start(): Promise<void> {
    this.stop();
    this.timer = setInterval(() => void this.prune(), this.options.pruneEveryMs ?? PRUNE_EVERY_MS);
    this.timer.unref();
    await this.prune();
  }

  stop(): void {
    if (this.timer === null) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
  }

  async describe(launch: AcceptedLaunch): Promise<void> {
    this.launching.add(launch.request.requestKey);
    await this.attempt(() => this.options.details.save(detailsOf(launch)));
  }

  async settle({ request: { requestKey } }: AcceptedLaunch): Promise<void> {
    this.launching.delete(requestKey);
    await this.prune();
  }

  private prune(): Promise<void> {
    const { clock, details } = this.options;
    const since = new Date(clock.now().getTime() - LAUNCH_HISTORY_MS);
    return this.attempt(() => details.prune({ since, launching: () => [...this.launching] }));
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.options.log.write({
        event: 'persistence-failed',
        step: 'details',
        failure: summarizeFailure(error),
      });
    }
  }
}
