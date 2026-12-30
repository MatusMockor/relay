import type { T3Thread } from './t3-schemas';

const runKey = ({ threadId, latestRunId, status }: T3Thread): string | null =>
  latestRunId ? JSON.stringify([threadId, latestRunId, status]) : null;

export class T3FinishTimes {
  private readonly seen = new Map<string, ReadonlyMap<string, string>>();

  settle(environmentId: string, finished: readonly T3Thread[]): T3Thread[] {
    const known = this.seen.get(environmentId);
    const threads = finished.map((thread) => ({
      ...thread,
      updatedAt: known?.get(runKey(thread) ?? '') ?? thread.updatedAt,
    }));
    const times = threads.flatMap((thread) => {
      const key = runKey(thread);
      return key === null ? [] : [[key, thread.updatedAt] as const];
    });
    this.seen.set(environmentId, new Map(times));
    return threads;
  }

  keepOnly(environmentIds: ReadonlySet<string>): void {
    [...this.seen.keys()]
      .filter((environmentId) => !environmentIds.has(environmentId))
      .forEach((environmentId) => {
        this.seen.delete(environmentId);
      });
  }
}
