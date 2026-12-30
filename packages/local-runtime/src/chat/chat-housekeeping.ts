import type { ChatSync, Logger } from '@relay/engine';
import type { BackgroundWorker } from '../background/background-worker';
import { PeriodicRunner } from '../background/periodic-runner';
import type { Timers } from '../platform/timers';
import { settleWithin } from './settle-within';

export interface ChatHousekeepingDeps {
  readonly sync: ChatSync;
  readonly intervalMs: number;
  readonly stopWaitMs: number;
  readonly timers: Timers;
  readonly logger: Logger;
}

export class ChatHousekeeping implements BackgroundWorker {
  readonly name = 'chat-housekeeping';
  private readonly retention: PeriodicRunner;

  constructor(private readonly deps: ChatHousekeepingDeps) {
    this.retention = new PeriodicRunner(
      async () => {
        await deps.sync.pruneExpired();
      },
      deps.intervalMs,
      deps.timers,
      (error) => {
        deps.logger.warn('Failed to prune chat messages', { error });
      },
    );
  }

  start(): Promise<void> {
    this.deps.sync.resume();
    this.retention.start();
    return Promise.resolve();
  }

  async stop(): Promise<void> {
    this.retention.stop();
    const { stopWaitMs, sync, timers } = this.deps;
    const stopping = Promise.all([this.retention.idle(), sync.release()]);
    await settleWithin(stopping, stopWaitMs, timers);
  }
}
