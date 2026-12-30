import type { Clock } from '@relay/engine';

const MINUTE_MS = 60_000;

export class ChatCallBudget {
  private tokens: number;
  private refilledAt: number;

  constructor(
    private readonly clock: Clock,
    private readonly callsPerMinute: number,
    private readonly maxBurst: number,
  ) {
    this.tokens = maxBurst;
    this.refilledAt = clock.now().getTime();
  }

  hasCall(): boolean {
    this.refill();
    return this.tokens >= 1;
  }

  spend(calls: number): void {
    this.refill();
    this.tokens -= calls;
  }

  private refill(): void {
    const now = this.clock.now().getTime();
    const earned = ((now - this.refilledAt) * this.callsPerMinute) / MINUTE_MS;
    this.tokens = Math.min(this.maxBurst, this.tokens + Math.max(0, earned));
    this.refilledAt = now;
  }
}
