import type { LaunchFailureReason, LaunchOutcome } from '../contract';
import { T3ClientError, type T3ToolFailureCode } from '../ports';

export type FailedLaunch = Extract<LaunchOutcome, { status: 'failed' }>;

export class LaunchRefusal extends Error {
  override readonly name = 'LaunchRefusal';

  constructor(
    readonly reason: LaunchFailureReason,
    readonly detail: string,
  ) {
    super(detail);
  }
}

const REASON_BY_CODE: Partial<Record<T3ToolFailureCode, LaunchFailureReason>> = {
  capability_denied: 'access-denied',
  runtime_mode_escalation_denied: 'access-denied',
  interaction_mode_escalation_denied: 'access-denied',
  provider_unavailable: 'agent-unavailable',
  model_unavailable: 'agent-unavailable',
};

const DETAIL_BY_REASON: Partial<Record<LaunchFailureReason, string>> = {
  'access-denied': 'T3 Code na túto akciu nedal oprávnenie.',
  'agent-unavailable': 'Vybraný agent alebo model teraz nie je dostupný.',
};

export const failedLaunch = (reason: LaunchFailureReason, detail: string): FailedLaunch => ({
  status: 'failed',
  reason,
  detail,
});

const describeToolFailure = (code: T3ToolFailureCode | null): FailedLaunch => {
  const reason = (code === null ? undefined : REASON_BY_CODE[code]) ?? 'unavailable';
  return failedLaunch(
    reason,
    DETAIL_BY_REASON[reason] ?? `T3 Code požiadavku odmietol (${code ?? 'neznámy dôvod'}).`,
  );
};

export const describeT3Failure = (error: T3ClientError): FailedLaunch => {
  const { failure } = error;
  if (failure.kind === 'tool') {
    return describeToolFailure(failure.code);
  }
  if (failure.kind === 'sign-in-required') {
    return failedLaunch('sign-in-required', 'Treba sa znova prihlásiť do T3 Code.');
  }
  if (failure.kind === 'protocol') {
    return failedLaunch('unavailable', 'T3 Code požiadavku neprijal. Možno beží v inej verzii.');
  }
  return failedLaunch('unavailable', 'T3 Code neodpovedá.');
};

export const toFailedLaunch = (error: unknown): FailedLaunch | null => {
  if (error instanceof LaunchRefusal) {
    return failedLaunch(error.reason, error.detail);
  }
  if (error instanceof T3ClientError) {
    return describeT3Failure(error);
  }
  return null;
};

export const mayHaveRun = (error: unknown): boolean => {
  if (!(error instanceof T3ClientError)) {
    return true;
  }
  const { failure } = error;
  if (failure.kind === 'tool') {
    return failure.code === null || failure.code === 'orchestration_error';
  }
  return failure.kind === 'reply-lost';
};
