import { Button } from '@relay/ui';

export interface MessengerStateProps {
  readonly title: string;
  readonly text: string;
  readonly failed?: boolean;
  readonly onRetry?: () => void;
}

export function MessengerState({ title, text, failed = false, onRetry }: MessengerStateProps) {
  return (
    <div className="cm-state">
      <div className="zero small" role={failed ? 'alert' : undefined}>
        <div className="zero-in">
          <h2>{title}</h2>
          <p>{text}</p>
          {onRetry === undefined ? null : (
            <div className="go">
              <Button onClick={onRetry}>Skúsiť znova</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function MessengerLoading({ label }: { readonly label: string }) {
  return (
    <div className="cm-state loading" role="status" aria-busy="true">
      {label}
    </div>
  );
}
