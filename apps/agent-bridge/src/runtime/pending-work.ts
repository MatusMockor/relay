import { setTimeout as delay } from 'node:timers/promises';

export class PendingWork {
  private readonly running = new Set<Promise<void>>();

  track(work: Promise<void>): void {
    const tracked = work
      .catch(() => undefined)
      .finally(() => {
        this.running.delete(tracked);
      });
    this.running.add(tracked);
  }

  async settle(withinMs: number): Promise<number> {
    const deadline = new AbortController();
    const expired = delay(withinMs, undefined, { signal: deadline.signal }).catch(() => undefined);
    await Promise.race([Promise.all(this.running), expired]);
    deadline.abort();
    return this.running.size;
  }
}
