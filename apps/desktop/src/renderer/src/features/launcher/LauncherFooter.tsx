import { ActButton } from '../agent-work/ActButton';
import { meaningOf } from '../agent-work/press/meaning';
import { CancelButton } from './CancelButton';

export interface LauncherFooterProps {
  readonly rememberFor: string | null;
  readonly another: boolean;
  readonly launching: boolean;
  readonly disabled: boolean;
  readonly onStart: (remember: boolean) => void;
  readonly onCancel: () => void;
}

export function LauncherFooter({
  rememberFor,
  another,
  launching,
  disabled,
  onStart,
  onCancel,
}: LauncherFooterProps) {
  const label = another ? 'Spustiť ďalšie' : 'Spustiť';
  return (
    <div className="lch-foot">
      <CancelButton disabled={launching} onCancel={onCancel} />
      {rememberFor === null ? null : (
        <ActButton
          meaning={meaningOf('start-remembered', label, rememberFor)}
          disabled={disabled}
          title={`Zapamätá sa pre ${rememberFor}`}
          onClick={() => {
            onStart(true);
          }}
        >
          {`${label} a zapamätať`}
        </ActButton>
      )}
      <ActButton
        meaning={meaningOf('start', label)}
        variant="primary"
        data-launch-start=""
        disabled={disabled}
        onClick={() => {
          onStart(false);
        }}
      >
        {launching ? 'Spúšťam…' : label}
      </ActButton>
    </div>
  );
}
