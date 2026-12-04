import { type QueueStallOptions, QueueStallWatchdog, type QueueWorkKind } from './queue-stall';

export class SerialQueue {
  private tail: Promise<void> = Promise.resolve();
  private readonly watchdog: QueueStallWatchdog | undefined;

  constructor(stall?: QueueStallOptions) {
    this.watchdog = stall === undefined ? undefined : new QueueStallWatchdog(stall);
  }

  enqueue<Result>(
    task: () => Promise<Result> | Result,
    kind: QueueWorkKind = 'operation',
  ): Promise<Result> {
    const watchdog = this.watchdog;
    if (watchdog === undefined) {
      return this.chain(task);
    }
    watchdog.enqueued(kind);
    return this.chain(async () => {
      try {
        return await task();
      } finally {
        watchdog.settled();
      }
    });
  }

  private chain<Result>(task: () => Promise<Result> | Result): Promise<Result> {
    const next = this.tail.then(task);
    this.tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}
