import { Button } from '@relay/ui';

export interface LauncherFooterProps {
  readonly rememberFor: string | null;
  readonly launching: boolean;
  readonly disabled: boolean;
  readonly onStart: (remember: boolean) => void;
}

export function LauncherFooter({ rememberFor, launching, disabled, onStart }: LauncherFooterProps) {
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
