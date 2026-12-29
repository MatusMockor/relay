import { Button } from '@relay/ui';

export interface LauncherFooterProps {
  readonly rememberFor: string | null;
  readonly locked: boolean;
  readonly launching: boolean;
  readonly disabled: boolean;
  readonly onStart: (remember: boolean) => void;
  readonly onVerify: () => void;
}

export function LauncherFooter({
  rememberFor,
  locked,
  launching,
  disabled,
  onStart,
  onVerify,
}: LauncherFooterProps) {
  if (locked) {
    return (
      <div className="lch-foot">
        <Button variant="primary" disabled={launching} onClick={onVerify}>
          {launching ? 'Overujem…' : 'Overiť znova'}
        </Button>
      </div>
    );
  }
  return (
    <div className="lch-foot">
      {rememberFor === null ? null : (
        <Button
          disabled={disabled}
          title={`Zapamätá sa pre ${rememberFor}`}
          onClick={() => {
            onStart(true);
          }}
        >
          Spustiť a zapamätať
        </Button>
      )}
      <Button
        variant="primary"
        disabled={disabled}
        onClick={() => {
          onStart(false);
        }}
      >
        {launching ? 'Spúšťam…' : 'Spustiť'}
      </Button>
    </div>
  );
}
