export interface ReconnectPolicy {
  readonly firstDelayMs: number;
  readonly maxDelayMs: number;
  readonly stableAfterMs: number;
}

export const DEFAULT_RECONNECT_POLICY: ReconnectPolicy = {
  firstDelayMs: 1000,
  maxDelayMs: 60_000,
  stableAfterMs: 30_000,
};

const MAX_EXPONENT = 10;

export class ReconnectDelay {
  private attempts = 0;

  constructor(private readonly policy: ReconnectPolicy) {}

  next(): number {
    const ceiling = Math.min(
      this.policy.firstDelayMs * 2 ** Math.min(this.attempts, MAX_EXPONENT),
      this.policy.maxDelayMs,
    );
    this.attempts += 1;
    return ceiling / 2 + Math.random() * (ceiling / 2);
  }

  afterLoss(connectedForMs: number): number {
    if (connectedForMs < this.policy.stableAfterMs) {
      return this.next();
    }
    this.attempts = 0;
    return 0;
  }
}
