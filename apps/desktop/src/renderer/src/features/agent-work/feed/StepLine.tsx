import type { AgentWorkStep } from '@relay/shared';
import { cx, Icon, type StrokeIconName } from '@relay/ui';
import { memo, useId, useMemo } from 'react';
import { summaryOf } from './step-summary';

const ICON: Readonly<Record<AgentWorkStep['state'], StrokeIconName>> = {
  running: 'spinner',
  done: 'check',
  failed: 'warning',
};

const STATE_TEXT: Readonly<Record<AgentWorkStep['state'], string>> = {
  running: 'prebieha',
  done: 'hotovo',
  failed: 'nepodarilo sa',
};

function StepIcon({ state }: Pick<AgentWorkStep, 'state'>) {
  return (
    <span className={cx('aw-step-i', state)} aria-hidden="true">
      <Icon name={ICON[state]} size={13} />
    </span>
  );
}

const StepDetail = memo(function StepDetail({ step }: { readonly step: AgentWorkStep }) {
  return (
    <li>
      <span className="aw-step">
        <StepIcon state={step.state} />
        {step.label}
        <span className="sr-only">{STATE_TEXT[step.state]}</span>
      </span>
      {step.detail === null ? null : (
        <pre tabIndex={0} aria-label={`Podrobnosti kroku ${step.label}`}>
          {step.detail}
        </pre>
      )}
    </li>
  );
});

export function WorkingLine() {
  return (
    <div className="aw-step" role="status">
      <StepIcon state="running" />
      Pracuje
    </div>
  );
}

export interface StepLineProps {
  readonly steps: readonly AgentWorkStep[];
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

export function StepLine({ steps, expanded, onToggle }: StepLineProps) {
  const listId = useId();
  const { state, label, hasMore } = useMemo(() => summaryOf(steps), [steps]);
  return (
    <div className="aw-steps">
      <div className="aw-step">
        <StepIcon state={state} />
        {label}
        {hasMore ? (
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            onClick={onToggle}
          >
            {expanded ? 'Skryť podrobnosti' : 'Podrobnosti'}
          </button>
        ) : null}
      </div>
      {expanded && hasMore ? (
        <ul id={listId} className="aw-step-list" aria-label="Kroky">
          {steps.map((step) => (
            <StepDetail key={step.id} step={step} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
