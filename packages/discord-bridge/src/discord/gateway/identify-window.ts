import type { GatewayInformation } from './gateway-information';

export const IDENTIFY_WINDOW_MS = 24 * 60 * 60 * 1000;
const RESERVE_SHARE = 0.1;
const UNKNOWN_RESET_MS = 60_000;

export interface IdentifyWindow {
  readonly startedAtMs: number;
  readonly used: number;
}

export interface IdentifyWindowRepository {
  find(applicationId: string): Promise<IdentifyWindow | null>;
  save(applicationId: string, window: IdentifyWindow, signal: AbortSignal): Promise<void>;
}

export interface IdentifyReport {
  readonly total: number;
  readonly remaining: number;
  readonly resetsAtMs: number;
}

export interface IdentifyState {
  readonly report: IdentifyReport;
  readonly window: IdentifyWindow | null;
}

const isCurrent = ({ startedAtMs }: IdentifyWindow, nowMs: number): boolean =>
  startedAtMs <= nowMs && nowMs < startedAtMs + IDENTIFY_WINDOW_MS;

export const toIdentifyReport = (
  { session_start_limit: limit }: Pick<GatewayInformation, 'session_start_limit'>,
  nowMs: number,
): IdentifyReport => ({
  total: limit.total,
  remaining: limit.remaining,
  resetsAtMs: nowMs + limit.reset_after,
});

export const countIdentify = (window: IdentifyWindow | null, nowMs: number): IdentifyWindow => {
  if (window === null || !isCurrent(window, nowMs)) {
    return { startedAtMs: nowMs, used: 1 };
  }
  return { ...window, used: window.used + 1 };
};

const reportedReset = (
  { remaining, resetsAtMs }: IdentifyReport,
  reserve: number,
  nowMs: number,
): number[] => {
  if (remaining > reserve) {
    return [];
  }
  return [resetsAtMs > nowMs ? resetsAtMs : nowMs + UNKNOWN_RESET_MS];
};

const countedReset = (window: IdentifyWindow | null, allowed: number, nowMs: number): number[] => {
  if (window === null || !isCurrent(window, nowMs) || window.used < allowed) {
    return [];
  }
  return [window.startedAtMs + IDENTIFY_WINDOW_MS];
};

export const identifyBlockedUntil = (
  { report, window }: IdentifyState,
  nowMs: number,
): number | null => {
  const reserve = Math.floor(report.total * RESERVE_SHARE);
  const resets = [
    ...reportedReset(report, reserve, nowMs),
    ...countedReset(window, report.total - reserve, nowMs),
  ];
  return resets.length === 0 ? null : Math.max(...resets);
};
