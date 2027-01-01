import type { AgentWorkDecision, AgentWorkDetail } from '@relay/shared';
import type { OpenedWork } from '../work-context';
import { outcomeOf } from '../write/write-outcome';
import {
  type DecisionAttempt,
  decisionOf,
  type DecisionState,
  setDecision,
} from './decision-store';

export const DECIDED_REREAD_MS = 3_000;

const isWaiting = (detail: AgentWorkDetail, requestId: string): boolean =>
  detail.requests.some(({ id }) => id === requestId);

const confirmGone = async ({ work, watcher }: OpenedWork, requestId: string): Promise<void> => {
  const isDone = () => decisionOf(work, requestId).kind === 'done';
  await new Promise((resolve) => {
    window.setTimeout(resolve, DECIDED_REREAD_MS);
  });
  if (!isDone()) {
    return;
  }
  await watcher.reread();
  if (isDone()) {
    setDecision(work, requestId, { kind: 'idle' });
  }
};

export const markDecided = (opened: OpenedWork, requestId: string): void => {
  setDecision(opened.work, requestId, { kind: 'done' });
  void confirmGone(opened, requestId);
};

const deliver = async (
  opened: OpenedWork,
  requestId: string,
  attempt: DecisionAttempt,
): Promise<void> => {
  const { work, client } = opened;
  const sending: DecisionState = { kind: 'sending', attempt };
  setDecision(work, requestId, sending);
  const outcome = await outcomeOf(() => client.decide({ ref: work, requestId, ...attempt }));
  if (decisionOf(work, requestId) !== sending) {
    return;
  }
  if (outcome.kind === 'done') {
    markDecided(opened, requestId);
    return;
  }
  setDecision(
    work,
    requestId,
    outcome.kind === 'uncertain' ? { ...outcome, attempt, check: 'none' } : outcome,
  );
};

export const decide = async (
  opened: OpenedWork,
  requestId: string,
  decision: AgentWorkDecision,
): Promise<void> => {
  const { kind } = decisionOf(opened.work, requestId);
  if (kind !== 'idle' && kind !== 'failed') {
    return;
  }
  await deliver(opened, requestId, { requestKey: crypto.randomUUID(), decision });
};

export const decideAgain = async (opened: OpenedWork, requestId: string): Promise<void> => {
  const state = decisionOf(opened.work, requestId);
  if (state.kind !== 'uncertain' || state.check !== 'missing') {
    return;
  }
  await deliver(opened, requestId, state.attempt);
};

export const checkDecision = async (opened: OpenedWork, requestId: string): Promise<void> => {
  const { work, watcher } = opened;
  const state = decisionOf(work, requestId);
  if (state.kind !== 'uncertain' || state.check === 'checking') {
    return;
  }
  const checking: DecisionState = { ...state, check: 'checking' };
  setDecision(work, requestId, checking);
  const detail = await watcher.reread();
  if (decisionOf(work, requestId) !== checking) {
    return;
  }
  if (detail === null) {
    setDecision(work, requestId, { ...state, check: 'failed' });
    return;
  }
  setDecision(
    work,
    requestId,
    isWaiting(detail, requestId) ? { ...state, check: 'missing' } : { kind: 'idle' },
  );
};

export const giveUpDecision = ({ work }: OpenedWork, requestId: string): void => {
  setDecision(work, requestId, { kind: 'idle' });
};
