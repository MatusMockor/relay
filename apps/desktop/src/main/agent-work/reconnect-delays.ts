const DELAYS_MS = [1_000, 2_000, 5_000, 10_000] as const;
const LONGEST_DELAY_MS = 30_000;
const STABLE_MS = 30_000;

export class ReconnectDelays {
  private attempts = 0;
  private connectedAt: number | null = null;

  constructor(private readonly now: () => Date) {}

  connected(): void {
    this.connectedAt = this.now().getTime();
  }

  next(): number {
    if (this.wasStable()) {
      this.reset();
    }
    const delay = DELAYS_MS[this.attempts] ?? LONGEST_DELAY_MS;
    this.attempts += 1;
    this.connectedAt = null;
    return delay;
  }

  reset(): void {
    this.attempts = 0;
  }

  private wasStable(): boolean {
    return this.connectedAt !== null && this.now().getTime() - this.connectedAt >= STABLE_MS;
  }
}
