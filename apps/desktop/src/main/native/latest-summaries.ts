import type { ThreadId, ThreadSummary } from '@relay/shared/domain';

interface Held {
  summary: ThreadSummary;
  holds: number;
}

export class LatestSummaries {
  private readonly held = new Map<ThreadId, Held>();

  hold(thread: ThreadSummary): void {
    const known = this.held.get(thread.id);
    if (known === undefined) {
      this.held.set(thread.id, { summary: thread, holds: 1 });
      return;
    }
    known.holds += 1;
  }

  remember(thread: ThreadSummary): void {
    const known = this.held.get(thread.id);
    if (known !== undefined) {
      known.summary = thread;
    }
  }

  latest(id: ThreadId): ThreadSummary | undefined {
    return this.held.get(id)?.summary;
  }

  release(id: ThreadId): void {
    const known = this.held.get(id);
    if (known === undefined) {
      return;
    }
    known.holds -= 1;
    if (known.holds <= 0) {
      this.held.delete(id);
    }
  }

  clear(): void {
    this.held.clear();
  }
}
