const ignore = (): void => undefined;

export class KeyedTurns {
  private readonly last = new Map<string, Promise<void>>();

  async take<Result>(key: string, turn: () => Result | Promise<Result>): Promise<Result> {
    const previous = this.last.get(key) ?? Promise.resolve();
    const running = previous.then(turn);
    const ended = running.then(ignore, ignore);
    this.last.set(key, ended);
    try {
      return await running;
    } finally {
      this.forget(key, ended);
    }
  }

  private forget(key: string, ended: Promise<void>): void {
    if (this.last.get(key) === ended) {
      this.last.delete(key);
    }
  }
}
