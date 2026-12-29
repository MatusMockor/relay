import type { ServiceReport } from '@relay/discord-bridge';
import { problemOf } from './service-problem';

export type ServicePhase =
  | 'off'
  | 'connecting'
  | 'running'
  | 'waiting-limit'
  | 'stopping'
  | 'failed';

export interface ServiceProblem {
  readonly at: string;
  readonly message: string;
}

export interface ServiceStatus {
  readonly phase: ServicePhase;
  readonly waitsUntil: string | null;
  readonly retryAt: string | null;
  readonly lastProblem: ServiceProblem | null;
}

export const OFF: ServiceStatus = {
  phase: 'off',
  waitsUntil: null,
  retryAt: null,
  lastProblem: null,
};

export const inPhase = (
  { lastProblem }: ServiceStatus,
  phase: ServicePhase,
  times: Partial<Pick<ServiceStatus, 'waitsUntil' | 'retryAt'>> = {},
): ServiceStatus => ({
  phase,
  waitsUntil: null,
  retryAt: null,
  ...times,
  lastProblem,
});

export interface ServiceFailure {
  readonly now: Date;
  readonly message: string | null;
  readonly delayMs?: number | null;
}

export const failed = (
  status: ServiceStatus,
  { delayMs = null, message, now }: ServiceFailure,
): ServiceStatus => {
  const retryAt = delayMs === null ? null : new Date(now.getTime() + delayMs).toISOString();
  const next = inPhase(status, 'failed', { retryAt });
  return message === null ? next : { ...next, lastProblem: { at: now.toISOString(), message } };
};

const moved = (status: ServiceStatus, report: ServiceReport): ServiceStatus => {
  if (report.event === 'gateway-ready' || report.event === 'gateway-resumed') {
    return inPhase(status, 'running');
  }
  if (report.event === 'gateway-closed' || report.event === 'gateway-retry') {
    return inPhase(status, 'connecting');
  }
  if (report.event === 'gateway-identify-wait') {
    return inPhase(status, 'waiting-limit', { waitsUntil: report.until });
  }
  return status;
};

export const afterReport = (
  status: ServiceStatus,
  report: ServiceReport,
  now: Date,
): ServiceStatus => {
  const next = moved(status, report);
  const message = problemOf(report);
  return message === null ? next : { ...next, lastProblem: { at: now.toISOString(), message } };
};
