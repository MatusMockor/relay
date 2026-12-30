import type { LauncherFailure } from '@relay/shared';
import { Button } from '@relay/ui';
import { useSignInRequest } from './sign-in/sign-in-request';

export interface LauncherProblemProps {
  readonly text: string;
  readonly reason: LauncherFailure['reason'] | null;
  readonly onRetry: (() => void) | null;
  readonly retryDisabled?: boolean;
}

export function LauncherProblem({
  text,
  reason,
  onRetry,
  retryDisabled = false,
}: LauncherProblemProps) {
  const requestSignIn = useSignInRequest();
  return (
    <div className="lch-problem" role="alert">
      <p>{text}</p>
      {reason === 'sign-in-required' ? <Button onClick={requestSignIn}>Prihlásiť sa</Button> : null}
      {onRetry === null ? null : (
        <Button disabled={retryDisabled} onClick={onRetry}>
          Skúsiť znova
        </Button>
      )}
    </div>
  );
}
