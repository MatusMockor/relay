export type QueueWorkKind = 'unit-of-work' | 'operation';

export interface QueueStall {
  readonly heldMs: number;
  readonly waiting: number;
  readonly waiterKind: QueueWorkKind;
  readonly waiterStack: string | undefined;
}

export interface QueueStallOptions {
  readonly onStall: (stall: QueueStall) => void;
  readonly stallAfterMs?: number;
}

export const DEFAULT_STALL_AFTER_MS = 10_000;

interface QueuedWork {
  readonly kind: QueueWorkKind;
  readonly stack: string | undefined;
  startedAt: number;
}

export class QueueStallWatchdog {
  private readonly works: QueuedWork[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watched: QueuedWork | undefined;

  constructor(private readonly options: QueueStallOptions) {}

  enqueued(kind: QueueWorkKind): void {
    const behindUnit = this.works.at(-1)?.kind === 'unit-of-work';
    const stack = behindUnit ? new Error().stack : undefined;
    this.works.push({ kind, stack, startedAt: Date.now() });
    this.watchRunning();
  }

  settled(): void {
    this.works.shift();
    this.stopWatching();
    const next = this.works[0];
    if (next === undefined) {
      return;
    }
    next.startedAt = Date.now();
    this.watchRunning();
  }

  private watchRunning(): void {
    const running = this.works[0];
    if (running?.kind !== 'unit-of-work' || this.works.length < 2 || this.watched === running) {
      return;
    }
    this.watched = running;
    this.timer = setTimeout(() => {
      this.report(running);
    }, this.options.stallAfterMs ?? DEFAULT_STALL_AFTER_MS);
  }

  private report(unit: QueuedWork): void {
    this.timer = undefined;
    const waiter = this.works[1];
    if (this.works[0] !== unit || waiter === undefined) {
      return;
    }
    const stall: QueueStall = {
      heldMs: Date.now() - unit.startedAt,
      waiting: this.works.length - 1,
      waiterKind: waiter.kind,
      waiterStack: waiter.stack,
    };
    try {
      this.options.onStall(stall);
    } catch {
      return;
    }
  }

  private stopWatching(): void {
    this.watched = undefined;
    if (this.timer === undefined) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
