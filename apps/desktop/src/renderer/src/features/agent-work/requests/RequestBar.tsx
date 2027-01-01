import type { ReactNode } from 'react';
import { useOpenedWork } from '../work-context';
import { type DecisionState, useDecision } from './decision-store';
import { UnsureDecision } from './UnsureDecision';

const PROGRESS: Readonly<Partial<Record<DecisionState['kind'], string>>> = {
  sending: 'Odosielam…',
  done: 'Odoslané',
};

export interface RequestBarProps {
  readonly requestId: string;
  readonly label: string;
  readonly blocked: boolean;
  readonly text: ReactNode;
  readonly children?: ReactNode;
}

export function RequestBar({ requestId, label, blocked, text, children }: RequestBarProps) {
  const { work } = useOpenedWork();
  const state = useDecision(work, requestId);
  const progress = PROGRESS[state.kind];
  return (
    <section className="aw-bar" aria-label={label}>
      {state.kind === 'uncertain' ? (
        <UnsureDecision requestId={requestId} state={state} blocked={blocked} />
      ) : (
        <>
          <div className="aw-bar-t">
            {text}
            {state.kind === 'failed' ? (
              <p className="cm-bad" role="alert">{`Nepodarilo sa odoslať: ${state.message}`}</p>
            ) : null}
          </div>
          {progress === undefined ? null : (
            <span className="cm-note" role="status">
              {progress}
            </span>
          )}
          {children === undefined ? null : <div className="aw-bar-f">{children}</div>}
        </>
      )}
    </section>
  );
}
