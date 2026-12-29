export interface BackoffPolicy {
  initialMs: number;
  maximumMs: number;
  stableAfterMs: number;
  identifySpacingMs: number;
}

export const DEFAULT_BACKOFF: BackoffPolicy = {
  initialMs: 1_000,
  maximumMs: 60_000,
  stableAfterMs: 5 * 60_000,
  identifySpacingMs: 5_500,
};

export const backoffDelay = (
  { initialMs, maximumMs }: Pick<BackoffPolicy, 'initialMs' | 'maximumMs'>,
  attempt: number,
): number => Math.min(maximumMs, initialMs * 2 ** attempt);
