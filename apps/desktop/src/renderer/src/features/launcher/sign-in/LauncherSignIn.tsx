import { useRef } from 'react';
import { CancelButton } from '../CancelButton';
import { PairingCodeNote } from '../settings/PairingCodeNote';
import { SignInForm, type SignInFormProps } from '../settings/SignInForm';
import { useKeptFocus } from '../use-kept-focus';

export interface LauncherSignInProps {
  readonly reason: string;
  readonly serverUrl: string;
  readonly signIn: SignInFormProps['signIn'];
  readonly onCancel: () => void;
}

export function LauncherSignIn({ reason, serverUrl, signIn, onCancel }: LauncherSignInProps) {
  const content = useRef<HTMLDivElement>(null);
  useKeptFocus(content);
  return (
    <div ref={content} className="lch-form">
      <p className="lch-lead">
        {reason} Prihlás ho a vyberieš projekt, agenta a model. Nič sa zatiaľ nespustí.
      </p>
      <PairingCodeNote />
      <SignInForm serverUrl={serverUrl} offersEdits signIn={signIn} />
      <div className="lch-foot">
        <CancelButton disabled={false} onCancel={onCancel} />
      </div>
    </div>
  );
}
