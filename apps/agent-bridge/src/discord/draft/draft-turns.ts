const ignore = (): void => undefined;

export class DraftTurns {
  private readonly last = new Map<string, Promise<void>>();

  async take<Result>(draftId: string, turn: () => Promise<Result>): Promise<Result> {
    const previous = this.last.get(draftId) ?? Promise.resolve();
    const running = previous.then(turn);
    const ended = running.then(ignore, ignore);
    this.last.set(draftId, ended);
    try {
      return await running;
    } finally {
      this.forget(draftId, ended);
    }
  }

  private forget(draftId: string, ended: Promise<void>): void {
    if (this.last.get(draftId) === ended) {
      this.last.delete(draftId);
    }
  }
}
