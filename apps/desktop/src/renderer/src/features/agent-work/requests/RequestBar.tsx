import type { AgentWorkRequest } from '@relay/shared';
import { type ReactNode, useEffect } from 'react';
import { useOpenedWork } from '../work-context';
import { followDecided } from './decide';
import { type DecisionState, useDecision } from './decision-store';
import { UnsureDecisionActs, UnsureDecisionText } from './UnsureDecision';

const PROGRESS: Readonly<Partial<Record<DecisionState['kind'], string>>> = {
  sending: 'Odosielam…',
  done: 'Odoslané',
};

export interface RequestBarProps {
  readonly request: AgentWorkRequest;
  readonly label: string;
  readonly blocked: boolean;
  readonly text: ReactNode;
  readonly children?: ReactNode;
}

export function RequestBar({ request, label, blocked, text, children }: RequestBarProps) {
  const opened = useOpenedWork();
  const { id } = request;
  const state = useDecision(opened.work, id);
  const progress = PROGRESS[state.kind];
  const decided = state.kind === 'done';
  useEffect(() => (decided ? followDecided(opened, id) : undefined), [decided, id, opened]);
  const acts =
    state.kind === 'uncertain' ? (
      <UnsureDecisionActs state={state} requestId={id} blocked={blocked} />
    ) : (
      children
    );
  return (
    <section className="aw-bar" aria-label={label}>
      <div className="aw-bar-t">
        {text}
        {state.kind === 'failed' ? (
          <p className="cm-bad" role="alert">{`Nepodarilo sa odoslať: ${state.message}`}</p>
        ) : null}
        {state.kind === 'uncertain' ? <UnsureDecisionText state={state} request={request} /> : null}
      </div>
      {progress === undefined ? null : (
        <span className="cm-note" role="status">
          {progress}
        </span>
      )}
      {acts === undefined ? null : <div className="aw-bar-f">{acts}</div>}
    </section>
  );
}
