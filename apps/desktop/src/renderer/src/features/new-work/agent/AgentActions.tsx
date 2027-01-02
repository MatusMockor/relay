import { ActButton } from '../../agent-work/ActButton';
import { meaningOf } from '../../agent-work/press/meaning';
import type { WorkPhase } from '../state/new-work-store';

export interface UncertainActionsProps {
  readonly phase: Extract<WorkPhase, { readonly kind: 'uncertain' }>;
  readonly lostFiles: boolean;
  readonly reachable?: boolean;
  readonly onCheck: () => void;
  readonly onResend: () => void;
}

export function UncertainActions({
  phase,
  lostFiles,
  reachable = true,
  onCheck,
  onResend,
}: UncertainActionsProps) {
  const { kind } = phase.check;
  return (
    <>
      {kind === 'done' && !lostFiles ? (
        <ActButton meaning="resend" onClick={onResend}>
          Poslať znova
        </ActButton>
      ) : null}
      <ActButton
        meaning="check"
        variant={reachable ? 'primary' : 'default'}
        disabled={kind === 'checking'}
        onClick={onCheck}
      >
        {kind === 'checking' ? 'Kontrolujem…' : 'Skontrolovať'}
      </ActButton>
    </>
  );
}

export interface StartActionProps {
  readonly label: string;
  readonly sending: boolean;
  readonly disabled: boolean;
  readonly onStart: () => void;
}

export function StartAction({ label, sending, disabled, onStart }: StartActionProps) {
  return (
    <ActButton
      meaning={meaningOf('start', label)}
      variant="primary"
      data-launch-start=""
      disabled={disabled}
      onClick={onStart}
    >
      {sending ? 'Zadávam…' : label}
    </ActButton>
  );
}
