export class WorkPulse {
  private readonly beats = new Map<string, number>();
  private readonly waiting = new Set<{ readonly key: string; readonly wake: () => void }>();

  beatOf(key: string): number {
    return this.beats.get(key) ?? 0;
  }

  wake(key: string): void {
    this.beats.set(key, this.beatOf(key) + 1);
    [...this.waiting]
      .filter((waiter) => waiter.key === key)
      .forEach(({ wake }) => {
        wake();
      });
  }

  rest(key: string, since: number, delayMs: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted || this.beatOf(key) !== since) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        this.waiting.delete(waiter);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const waiter = { key, wake: finish };
      const timer = setTimeout(finish, delayMs);
      this.waiting.add(waiter);
      signal.addEventListener('abort', finish, { once: true });
    });
  }
}
