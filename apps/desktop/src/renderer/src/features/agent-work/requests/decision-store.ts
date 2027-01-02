import { type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { createDraftStore } from '../../messenger/state/keyed-drafts';
import { type DecisionAttempt, type DecisionDraft, localDecisions } from './decision-drafts';

export type DecisionState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending'; readonly attempt: DecisionAttempt }
  | {
      readonly kind: 'uncertain';
      readonly attempt: DecisionAttempt;
      readonly message: string | null;
      readonly check: 'none' | 'checking' | 'missing' | 'failed';
    }
  | { readonly kind: 'failed'; readonly attempt: DecisionAttempt; readonly message: string }
  | { readonly kind: 'done' };

export type UncertainDecision = Extract<DecisionState, { readonly kind: 'uncertain' }>;
export type FailedDecision = Extract<DecisionState, { readonly kind: 'failed' }>;
export type Decisions = Readonly<Record<string, DecisionState>>;

const IDLE: DecisionState = { kind: 'idle' };
const NONE: Decisions = {};

const toDraft = (decisions: Decisions): DecisionDraft | null => {
  const attempts = Object.entries(decisions).flatMap(
    ([requestId, state]): [string, DecisionAttempt][] =>
      state.kind === 'sending' || state.kind === 'uncertain' ? [[requestId, state.attempt]] : [],
  );
  return attempts.length === 0 ? null : Object.fromEntries(attempts);
};

const fromDraft = (draft: DecisionDraft): Decisions =>
  Object.fromEntries(
    Object.entries(draft).map(([requestId, attempt]): [string, UncertainDecision] => [
      requestId,
      { kind: 'uncertain', attempt, message: null, check: 'none' },
    ]),
  );

const store = createDraftStore<Decisions, DecisionDraft>({
  empty: NONE,
  storage: localDecisions,
  isBlank: (decisions) => Object.values(decisions).every(({ kind }) => kind === 'idle'),
  toDraft,
  fromDraft,
});

export const decisionsOf = (work: AgentWorkRef): Decisions => store.of(agentWorkKeyOf(work));

export const decisionOf = (work: AgentWorkRef, requestId: string): DecisionState =>
  decisionsOf(work)[requestId] ?? IDLE;

export const useDecisions = (work: AgentWorkRef): Decisions => store.use(agentWorkKeyOf(work));

export const useDecision = (work: AgentWorkRef, requestId: string): DecisionState =>
  useDecisions(work)[requestId] ?? IDLE;

export const setDecision = (
  work: AgentWorkRef,
  requestId: string,
  decision: DecisionState,
): void => {
  store.patch(agentWorkKeyOf(work), { [requestId]: decision });
};

const forgetDecisions = (
  workKey: string,
  isForgotten: (requestId: string, kind: DecisionState['kind']) => boolean,
): void => {
  const forgotten = Object.entries(store.of(workKey)).filter(([requestId, { kind }]) =>
    isForgotten(requestId, kind),
  );
  if (forgotten.length > 0) {
    store.patch(workKey, Object.fromEntries(forgotten.map(([requestId]) => [requestId, IDLE])));
  }
};

export const keepDecisionsOn = (work: AgentWorkRef, requestIds: readonly string[]): void => {
  forgetDecisions(
    agentWorkKeyOf(work),
    (requestId, kind) => kind === 'done' && !requestIds.includes(requestId),
  );
};

export const forgetFailedDecisions = (workKey: string): void => {
  forgetDecisions(workKey, (_requestId, kind) => kind === 'failed');
};

export interface UnsettledDecision {
  readonly requestId: string;
  readonly state: UncertainDecision | FailedDecision;
}

export const goneUnsettled = (
  decisions: Decisions,
  requestIds: readonly string[],
): readonly UnsettledDecision[] =>
  Object.entries(decisions).flatMap(([requestId, state]) =>
    (state.kind === 'uncertain' || state.kind === 'failed') && !requestIds.includes(requestId)
      ? [{ requestId, state }]
      : [],
  );

export const resetDecisions = store.reset;
