import { ActButton } from '../agent-work/ActButton';
import { CancelButton } from './CancelButton';

export interface UnsettledFooterProps {
  readonly launching: boolean;
  readonly checking: boolean;
  readonly disabled: boolean;
  readonly onVerify: () => void;
  readonly onStartAnyway: () => void;
  readonly onCancel: () => void;
}

export function UnsettledFooter({
  launching,
  checking,
  disabled,
  onVerify,
  onStartAnyway,
  onCancel,
}: UnsettledFooterProps) {
  return (
    <div className="lch-foot">
      <CancelButton disabled={launching} onCancel={onCancel} />
      <ActButton meaning="start-anyway" disabled={disabled} onClick={onStartAnyway}>
        {launching ? 'Spúšťam…' : 'Spustiť aj tak'}
      </ActButton>
      <ActButton
        meaning="verify"
        variant="primary"
        disabled={launching || checking}
        onClick={onVerify}
      >
        {checking ? 'Overujem…' : 'Overiť znova'}
      </ActButton>
    </div>
  );
}
