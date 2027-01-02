import type { AgentWorkRequest } from '@relay/shared';
import { type ReactNode, useEffect } from 'react';
import { useOpenedWork } from '../work-context';
import { useUnsentText } from '../write/use-unsent-text';
import { followDecided } from './decide';
import { type DecisionState, useDecision } from './decision-store';
import { CancelReason, ReasonTitle } from './ReasonBar';
import { useRequestActions } from './use-request-actions';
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
  const unsentText = useUnsentText();
  const { id } = request;
  const state = useDecision(opened.work, id);
  const { note, busy, cancel } = useRequestActions(id, blocked);
  const progress = PROGRESS[state.kind];
  const decided = state.kind === 'done';
  useEffect(() => (decided ? followDecided(opened, id) : undefined), [decided, id, opened]);
  const acts =
    state.kind === 'uncertain' ? (
      <UnsureDecisionActs state={state} requestId={id} blocked={blocked} />
    ) : (
      <>
        {children}
        {note === null ? null : <CancelReason note={note} disabled={busy} onCancel={cancel} />}
      </>
    );
  return (
    <section className="aw-bar" aria-label={label} data-request={id}>
      <div className="aw-bar-t">
        {text}
        {note === null ? null : <ReasonTitle note={note} />}
        {state.kind === 'failed' ? (
          <p className="cm-bad" role="alert">
            {unsentText('Nepodarilo sa odoslať', state.message)}
          </p>
        ) : null}
        {state.kind === 'uncertain' ? <UnsureDecisionText state={state} request={request} /> : null}
      </div>
      {progress === undefined ? null : (
        <span className="cm-note" role="status">
          {progress}
        </span>
      )}
      {children === undefined && state.kind !== 'uncertain' ? null : (
        <div className="aw-bar-f">{acts}</div>
      )}
    </section>
  );
}
