import type { JournaledSend, JournalState } from './journaled-send';

export interface RecoveryPlan {
  readonly unsent: readonly JournaledSend[];
  readonly check: readonly JournaledSend[];
  readonly finish: readonly JournaledSend[];
}

type Step = keyof RecoveryPlan;

const STEP_OF: Readonly<Record<JournalState, Step>> = {
  pending: 'unsent',
  reopened: 'unsent',
  failed: 'unsent',
  sending: 'check',
  uncertain: 'check',
  delivered: 'finish',
};

export const recoveryPlan = (
  entries: readonly JournaledSend[],
  active: ReadonlySet<string>,
): RecoveryPlan => {
  const idle = entries.filter(({ id }) => !active.has(id));
  const stepOf = (step: Step) => idle.filter(({ state }) => STEP_OF[state] === step);
  return { unsent: stepOf('unsent'), check: stepOf('check'), finish: stepOf('finish') };
};

export type UncertainKind = 'maybe-sent' | 'unknown' | 'confirmed';

export interface UncertainRow {
  readonly entry: JournaledSend;
  readonly kind: UncertainKind;
}

export type CheckedStatus = (entry: JournaledSend) => 'not_found' | 'unknown' | 'confirmed' | null;

const checkedRow = (entry: JournaledSend, status: ReturnType<CheckedStatus>): UncertainRow[] => {
  if (status === 'unknown' || status === 'confirmed') {
    return [{ entry, kind: status }];
  }
  if (status === 'not_found' || entry.state === 'uncertain') {
    return [{ entry, kind: 'maybe-sent' }];
  }
  return [];
};

export const uncertainRows = (plan: RecoveryPlan, statusOf: CheckedStatus): UncertainRow[] => [
  ...plan.unsent
    .filter(({ uncertainSeen }) => uncertainSeen)
    .map((entry): UncertainRow => ({ entry, kind: 'maybe-sent' })),
  ...plan.check.flatMap((entry) => checkedRow(entry, statusOf(entry))),
];
