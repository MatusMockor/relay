import { Button } from '@relay/ui';

export interface LauncherFooterProps {
  readonly rememberFor: string | null;
  readonly another: boolean;
  readonly launching: boolean;
  readonly disabled: boolean;
  readonly onStart: (remember: boolean) => void;
}

export function LauncherFooter({
  rememberFor,
  another,
  launching,
  disabled,
  onStart,
}: LauncherFooterProps) {
  const label = another ? 'Spustiť ďalšie' : 'Spustiť';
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
          {`${label} a zapamätať`}
        </Button>
      )}
      <Button
        variant="primary"
        disabled={disabled}
        onClick={() => {
          onStart(false);
        }}
      >
        {launching ? 'Spúšťam…' : label}
      </Button>
    </div>
  );
}
