import type { LauncherConnection } from '@relay/shared';
import { CancelButton } from '../CancelButton';
import { SignInForm, type SignInFormProps } from '../settings/SignInForm';

export interface LauncherSignInProps {
  readonly connection: LauncherConnection;
  readonly signIn: SignInFormProps['signIn'];
  readonly onCancel: () => void;
}

export function LauncherSignIn({ connection, signIn, onCancel }: LauncherSignInProps) {
  const reason =
    connection.state === 'expired'
      ? 'Prihlásenie do T3 Code vypršalo.'
      : 'Relay ešte nie je prihlásený do T3 Code.';
  return (
    <div className="lch-form">
      <p className="lch-lead">
        {reason} Prihlás ho a vyberieš projekt, agenta a model. Nič sa zatiaľ nespustí.
      </p>
      <SignInForm serverUrl={connection.serverUrl ?? ''} offersEdits signIn={signIn} />
      <div className="lch-foot">
        <CancelButton disabled={false} onCancel={onCancel} />
      </div>
    </div>
  );
}
