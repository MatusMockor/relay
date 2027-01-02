import type { AgentSourceSnapshot } from '@relay/shared/domain';

export const VISIBLE_REFRESH_MS = 15_000;
export const BACKGROUND_REFRESH_MS = 2 * 60_000;
export const ACTIVE_REFRESH_MS = 25_000;
export const VISIBLE_BACKOFF_LIMIT_MS = 60_000;
export const BACKGROUND_BACKOFF_LIMIT_MS = 10 * 60_000;

export interface PaceFacts {
  readonly isVisible: boolean;
  readonly canReadActive: boolean;
  readonly failures: number;
  readonly sinceFullReadMs: number;
  readonly latest: AgentSourceSnapshot | null;
}

export interface NextReading {
  readonly kind: 'full' | 'active';
  readonly delayMs: number;
  readonly keepsConnection: boolean;
}

const backedOff = (intervalMs: number, failures: number, limitMs: number): number =>
  Math.min(intervalMs * 2 ** Math.max(0, failures - 1), limitMs);

const hasActiveRuns = (snapshot: AgentSourceSnapshot | null): boolean =>
  snapshot?.status === 'ok' &&
  snapshot.runs.some(({ state }) => state === 'working' || state === 'needsMe');

const fullAfter = (delayMs: number): NextReading => ({
  kind: 'full',
  delayMs,
  keepsConnection: false,
});

export const nextReading = (facts: PaceFacts): NextReading => {
  if (facts.isVisible) {
    return {
      kind: 'full',
      delayMs: backedOff(VISIBLE_REFRESH_MS, facts.failures, VISIBLE_BACKOFF_LIMIT_MS),
      keepsConnection: facts.failures === 0,
    };
  }
  if (facts.failures > 0) {
    return fullAfter(backedOff(BACKGROUND_REFRESH_MS, facts.failures, BACKGROUND_BACKOFF_LIMIT_MS));
  }
  const untilFullMs = Math.max(0, BACKGROUND_REFRESH_MS - facts.sinceFullReadMs);
  if (!facts.canReadActive || !hasActiveRuns(facts.latest)) {
    return fullAfter(untilFullMs);
  }
  return untilFullMs > ACTIVE_REFRESH_MS
    ? { kind: 'active', delayMs: ACTIVE_REFRESH_MS, keepsConnection: true }
    : { kind: 'full', delayMs: untilFullMs, keepsConnection: true };
};
