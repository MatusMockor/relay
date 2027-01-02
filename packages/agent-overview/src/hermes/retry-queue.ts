const FIRST_DELAY_MS = 30_000;
const MAX_DELAY_MS = 5 * 60_000;

export interface QueuedConversation {
  readonly sessionId: string;
  readonly mark: string;
  readonly activity: number;
}

interface Attempts {
  readonly mark: string;
  readonly failures: number;
  readonly notBefore: number;
}

export class RetryQueue {
  private readonly attempts = new Map<string, Attempts>();

  due<Conversation extends QueuedConversation>(
    waiting: readonly Conversation[],
    now: Date,
  ): Conversation[] {
    return waiting
      .filter(({ sessionId }) => (this.attempts.get(sessionId)?.notBefore ?? 0) <= now.getTime())
      .sort(
        (left, right) =>
          this.failuresOf(left.sessionId) - this.failuresOf(right.sessionId) ||
          right.activity - left.activity,
      );
  }

  fail({ sessionId, mark }: QueuedConversation, now: Date): void {
    const failures = this.failuresOf(sessionId) + 1;
    const delay = Math.min(FIRST_DELAY_MS * 2 ** (failures - 1), MAX_DELAY_MS);
    this.attempts.set(sessionId, { mark, failures, notBefore: now.getTime() + delay });
  }

  succeed(sessionId: string): void {
    this.attempts.delete(sessionId);
  }

  keepOnly(marks: ReadonlyMap<string, string>): void {
    [...this.attempts]
      .filter(([sessionId, { mark }]) => marks.get(sessionId) !== mark)
      .forEach(([sessionId]) => {
        this.attempts.delete(sessionId);
      });
  }

  private failuresOf(sessionId: string): number {
    return this.attempts.get(sessionId)?.failures ?? 0;
  }
}
