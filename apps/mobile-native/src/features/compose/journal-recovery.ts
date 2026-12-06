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
