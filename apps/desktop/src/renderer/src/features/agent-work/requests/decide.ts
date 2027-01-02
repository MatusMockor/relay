import type { AgentWorkDecision, AgentWorkDetail } from '@relay/shared';
import { moveAfterDecision } from '../series/after-decision';
import { markItemDecided } from '../series/series-store';
import type { OpenedWork } from '../work-context';
import { outcomeOf, outcomeOfRepeat } from '../write/write-outcome';
import type { DecisionAttempt } from './decision-drafts';
import { decisionOf, type DecisionState, setDecision } from './decision-store';

export const DECIDED_REREAD_MS = 3_000;

const isWaiting = (detail: AgentWorkDetail, requestId: string): boolean =>
  detail.requests.some(({ id }) => id === requestId);

export const followDecided = ({ work, watcher }: OpenedWork, requestId: string): (() => void) => {
  let followed = true;
  const timer = window.setTimeout(() => {
    void watcher.reread().then(() => {
      if (followed && decisionOf(work, requestId).kind === 'done') {
        setDecision(work, requestId, { kind: 'idle' });
      }
    });
  }, DECIDED_REREAD_MS);
  return () => {
    followed = false;
    window.clearTimeout(timer);
  };
};

export const markDecided = ({ work }: OpenedWork, requestId: string): void => {
  setDecision(work, requestId, { kind: 'done' });
  markItemDecided(work);
};

const deliver = async (
  opened: OpenedWork,
  requestId: string,
  attempt: DecisionAttempt,
  repeated: boolean,
): Promise<void> => {
  const { work, client } = opened;
  const sending: DecisionState = { kind: 'sending', attempt };
  setDecision(work, requestId, sending);
  const write = () => client.decide({ ref: work, requestId, ...attempt, repeated });
  const outcome = await (repeated ? outcomeOfRepeat(write) : outcomeOf(write));
  if (decisionOf(work, requestId) !== sending) {
    return;
  }
  if (outcome.kind === 'done') {
    markDecided(opened, requestId);
    await moveAfterDecision(opened, requestId);
    return;
  }
  setDecision(
    work,
    requestId,
    outcome.kind === 'uncertain' ? { ...outcome, attempt, check: 'none' } : { ...outcome, attempt },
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
  await deliver(opened, requestId, { requestKey: crypto.randomUUID(), decision }, false);
};

export const decideAgain = async (opened: OpenedWork, requestId: string): Promise<void> => {
  const state = decisionOf(opened.work, requestId);
  if (state.kind !== 'uncertain' || state.check !== 'missing') {
    return;
  }
  await deliver(opened, requestId, state.attempt, true);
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
    isWaiting(detail, requestId) ? { ...state, check: 'missing' } : state,
  );
};

export const giveUpDecision = ({ work }: OpenedWork, requestId: string): void => {
  setDecision(work, requestId, { kind: 'idle' });
};
