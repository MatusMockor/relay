export interface BackoffPolicy {
  initialMs: number;
  maximumMs: number;
}

export const DEFAULT_BACKOFF: BackoffPolicy = { initialMs: 1_000, maximumMs: 60_000 };

export const backoffDelay = ({ initialMs, maximumMs }: BackoffPolicy, attempt: number): number =>
  Math.min(maximumMs, initialMs * 2 ** attempt);
