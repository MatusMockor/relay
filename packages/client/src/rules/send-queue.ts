export const DEFAULT_UNDO_SEND_MS = 5_000;

export interface PendingSend {
  cancel(): boolean;
}

type Commit = () => Promise<void>;

export type ElapsedClock = () => number;

const monotonicNow: ElapsedClock = () => performance.now();

interface QueuedCommit {
  readonly commit: Commit;
  remainingMs: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
}

export class DeferredQueue {
  private readonly pending = new Map<number, QueuedCommit>();
  private readonly inFlight = new Set<Promise<void>>();
  private sequence = 0;
  private paused = false;

  constructor(private readonly elapsed: ElapsedClock = monotonicNow) {}

  enqueue(delayMs: number, commit: Commit): PendingSend {
    this.sequence += 1;
    const id = this.sequence;
    const entry: QueuedCommit = {
      commit,
      remainingMs: delayMs,
      startedAt: this.elapsed(),
      timer: null,
    };
    this.pending.set(id, entry);
    if (!this.paused) {
      this.arm(id, entry);
    }
    return {
      cancel: () => {
        const queued = this.pending.get(id);
        if (queued === undefined) {
          return false;
        }
        this.disarm(queued);
        this.pending.delete(id);
        return true;
      },
    };
  }

  pause(): void {
    if (this.paused) {
      return;
    }
    this.paused = true;
    this.pending.forEach((entry) => {
      if (entry.timer === null) {
        return;
      }
      this.disarm(entry);
      entry.remainingMs = Math.max(0, entry.remainingMs - (this.elapsed() - entry.startedAt));
    });
  }

  resume(): void {
    if (!this.paused) {
      return;
    }
    this.paused = false;
    this.pending.forEach((entry, id) => {
      this.arm(id, entry);
    });
  }

  async flushAll(): Promise<void> {
    const entries = [...this.pending.values()];
    this.pending.clear();
    entries.forEach((entry) => {
      this.disarm(entry);
      this.track(entry.commit);
    });
    await Promise.all([...this.inFlight]);
  }

  async whenStartedSettle(): Promise<void> {
    await Promise.all([...this.inFlight]);
  }

  private arm(id: number, entry: QueuedCommit): void {
    entry.startedAt = this.elapsed();
    entry.timer = setTimeout(() => {
      this.pending.delete(id);
      this.track(entry.commit);
    }, entry.remainingMs);
  }

  private disarm(entry: QueuedCommit): void {
    if (entry.timer === null) {
      return;
    }
    clearTimeout(entry.timer);
    entry.timer = null;
  }

  private track(commit: Commit): void {
    const run = Promise.resolve()
      .then(commit)
      .catch(() => undefined)
      .finally(() => {
        this.inFlight.delete(run);
      });
    this.inFlight.add(run);
  }
}

export const sendQueue = new DeferredQueue();
