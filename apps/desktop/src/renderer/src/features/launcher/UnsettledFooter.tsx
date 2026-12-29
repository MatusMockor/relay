import { Button } from '@relay/ui';

export interface UnsettledFooterProps {
  readonly launching: boolean;
  readonly checking: boolean;
  readonly disabled: boolean;
  readonly onVerify: () => void;
  readonly onStartAnyway: () => void;
}

export function UnsettledFooter({
  launching,
  checking,
  disabled,
  onVerify,
  onStartAnyway,
}: UnsettledFooterProps) {
  return (
    <div className="lch-foot">
      <Button disabled={disabled} onClick={onStartAnyway}>
        {launching ? 'Spúšťam…' : 'Spustiť aj tak'}
      </Button>
      <Button variant="primary" disabled={launching || checking} onClick={onVerify}>
        {checking ? 'Overujem…' : 'Overiť znova'}
      </Button>
    </div>
  );
}
