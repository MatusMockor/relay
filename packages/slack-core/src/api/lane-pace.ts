export interface PaceLimit {
  readonly key: string;
  readonly intervalMs: number;
}

export class LanePace {
  private readonly nextAt = new Map<string, number>();

  get settled(): boolean {
    const now = Date.now();
    return [...this.nextAt.values()].every((at) => at <= now);
  }

  readyAt(limits: readonly PaceLimit[]): number {
    return Math.max(0, ...limits.map(({ key }) => this.nextAt.get(key) ?? 0));
  }

  note(limits: readonly PaceLimit[]): void {
    const now = Date.now();
    for (const [key, at] of this.nextAt) {
      if (at <= now) {
        this.nextAt.delete(key);
      }
    }
    for (const { key, intervalMs } of limits) {
      this.nextAt.set(key, now + intervalMs);
    }
  }
}
