import type { LauncherFailure } from '@relay/shared';
import { Button } from '@relay/ui';
import { setUi } from '../../state/ui-store';
import { closeLauncher } from './launcher-store';

export interface LauncherProblemProps {
  readonly text: string;
  readonly reason: LauncherFailure['reason'] | null;
  readonly onRetry: (() => void) | null;
  readonly retryDisabled?: boolean;
}

const openSignIn = (): void => {
  closeLauncher();
  setUi({ overlay: { kind: 'settings', section: 'agents', adding: false } });
};

export function LauncherProblem({
  text,
  reason,
  onRetry,
  retryDisabled = false,
}: LauncherProblemProps) {
  return (
    <div className="lch-problem" role="alert">
      <p>{text}</p>
      {reason === 'sign-in-required' ? <Button onClick={openSignIn}>Prihlásiť sa</Button> : null}
      {onRetry === null ? null : (
        <Button disabled={retryDisabled} onClick={onRetry}>
          Skúsiť znova
        </Button>
      )}
    </div>
  );
}
