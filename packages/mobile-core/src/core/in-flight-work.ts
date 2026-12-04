import type { Logger } from '@relay/engine';
import type { Timers } from '@relay/local-runtime';

export const CORE_DRAIN_TIMEOUT_MS = 2_000;

export interface InFlightWorkDeps {
  readonly logger: Logger;
  readonly timers: Timers;
  readonly drainTimeoutMs?: number;
}

export class InFlightWork {
  private readonly running = new Set<Promise<void>>();

  constructor(private readonly deps: InFlightWorkDeps) {}

  track(work: Promise<void>): void {
    const tracked = work.catch((error: unknown) => {
      this.deps.logger.error('A core request could not be answered', { error });
    });
    this.running.add(tracked);
    void tracked.finally(() => {
      this.running.delete(tracked);
    });
  }

  drain(): Promise<void> {
    if (this.running.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const deadline = this.deps.timers.after(
        this.deps.drainTimeoutMs ?? CORE_DRAIN_TIMEOUT_MS,
        () => {
          this.deps.logger.warn('Core requests were still running at shutdown', {
            running: this.running.size,
          });
          resolve();
        },
      );
      void Promise.allSettled([...this.running]).then(() => {
        deadline.cancel();
        resolve();
      });
    });
  }
}
