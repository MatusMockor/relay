import { type AgentWorkDecision, type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { create } from 'zustand';

export interface DecisionAttempt {
  readonly requestKey: string;
  readonly decision: AgentWorkDecision;
}

export type DecisionState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending'; readonly attempt: DecisionAttempt }
  | {
      readonly kind: 'uncertain';
      readonly attempt: DecisionAttempt;
      readonly message: string | null;
      readonly check: 'none' | 'checking' | 'missing' | 'failed';
    }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'done' };

type Decisions = Readonly<Record<string, DecisionState>>;

const IDLE: DecisionState = { kind: 'idle' };

const useDecisionStore = create<{ readonly decisions: Decisions }>(() => ({ decisions: {} }));

const prefixOf = (work: AgentWorkRef): string => `${agentWorkKeyOf(work)}#`;
const keyOf = (work: AgentWorkRef, requestId: string): string => `${prefixOf(work)}${requestId}`;

export const decisionOf = (work: AgentWorkRef, requestId: string): DecisionState =>
  useDecisionStore.getState().decisions[keyOf(work, requestId)] ?? IDLE;

export const useDecision = (work: AgentWorkRef, requestId: string): DecisionState =>
  useDecisionStore(({ decisions }) => decisions[keyOf(work, requestId)] ?? IDLE);

export const setDecision = (
  work: AgentWorkRef,
  requestId: string,
  decision: DecisionState,
): void => {
  useDecisionStore.setState(({ decisions }) => {
    const { [keyOf(work, requestId)]: _, ...rest } = decisions;
    return {
      decisions: decision.kind === 'idle' ? rest : { ...rest, [keyOf(work, requestId)]: decision },
    };
  });
};

export const keepDecisionsOn = (work: AgentWorkRef, requestIds: readonly string[]): void => {
  const kept = new Set(requestIds.map((id) => keyOf(work, id)));
  const { decisions } = useDecisionStore.getState();
  const rest = Object.entries(decisions).filter(
    ([key]) => !key.startsWith(prefixOf(work)) || kept.has(key),
  );
  if (rest.length !== Object.keys(decisions).length) {
    useDecisionStore.setState({ decisions: Object.fromEntries(rest) });
  }
};

export const resetDecisions = (): void => {
  useDecisionStore.setState({ decisions: {} });
};
