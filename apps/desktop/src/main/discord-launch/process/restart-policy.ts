import { ServiceExit, type ServiceReport } from '@relay/discord-bridge';

export interface RestartPolicy {
  readonly initialMs: number;
  readonly maximumMs: number;
  readonly stableAfterMs: number;
  readonly takenRetryMs: number;
}

export const DEFAULT_RESTART_POLICY: RestartPolicy = {
  initialMs: 1_000,
  maximumMs: 5 * 60_000,
  stableAfterMs: 10 * 60_000,
  takenRetryMs: 60_000,
};

export type EndReason = 'crashed' | 'already-running' | 'fatal';

export const endReasonOf = (report: ServiceReport): EndReason | null => {
  if (report.event === 'gateway-fatal') {
    return 'fatal';
  }
  if (report.event !== 'service-failed') {
    return null;
  }
  return report.reason === 'configuration' ? 'fatal' : report.reason;
};

export const settledReason = (reason: EndReason, exitCode: number | null): EndReason =>
  reason === 'crashed' && exitCode === ServiceExit.refused ? 'fatal' : reason;

export const restartDelay = (
  policy: RestartPolicy,
  reason: EndReason,
  failures: number,
): number | null => {
  if (reason === 'fatal') {
    return null;
  }
  if (reason === 'already-running') {
    return policy.takenRetryMs;
  }
  return Math.min(policy.initialMs * 2 ** Math.max(0, failures - 1), policy.maximumMs);
};
