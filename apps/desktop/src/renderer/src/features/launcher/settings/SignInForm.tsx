import { describeError } from '@relay/client';
import { Button, Switch } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { useFormFocus } from '../../connect/use-form-focus';
import { ConnectInput } from '../../settings/task-systems/ConnectInput';
import { SettingRow } from '../../settings/SettingRow';
import {
  parseSignInForm,
  SIGN_IN_FAILURES,
  type SignInErrors,
  type SignInProblem,
} from './sign-in-form';
import type { useLauncherConnection } from './use-launcher-connection';

export interface SignInFormProps {
  readonly serverUrl: string;
  readonly offersEdits: boolean;
  readonly signIn: ReturnType<typeof useLauncherConnection>['signIn'];
}

export function SignInForm({ serverUrl, offersEdits, signIn }: SignInFormProps) {
  const [typedUrl, setTypedUrl] = useState<string | null>(null);
  const [entered, setEntered] = useState({ pairingCode: '', allowEdits: false });
  const [offeredUrl, setOfferedUrl] = useState(serverUrl);
  if (offeredUrl !== serverUrl) {
    setOfferedUrl(serverUrl);
    if (typedUrl === null) {
      setEntered((current) => ({ ...current, pairingCode: '' }));
    }
  }
  const values = { ...entered, serverUrl: typedUrl ?? serverUrl };
  const [errors, setErrors] = useState<SignInErrors>({});
  const [failure, setFailure] = useState<SignInProblem | null>(null);
  const formRef = useFormFocus({
    errors,
    focusFirst: false,
    failure: signIn.isPending ? null : (failure?.text ?? null),
    failureField: failure?.field ?? null,
  });
  const submit = () => {
    const form = parseSignInForm(values);
    setFailure(null);
    if (!form.ok) {
      setErrors(form.errors);
      return;
    }
    setErrors({});
    setEntered((current) => ({ ...current, pairingCode: '' }));
    void signIn.mutateAsync(form.input).then(
      (result) => {
        if (result.status === 'failed') {
          setFailure(SIGN_IN_FAILURES[result.reason]);
          return;
        }
        showToast('Relay je prihlásený do T3 Code.');
      },
      (error: unknown) => {
        setFailure({ text: describeError(error), field: 'pairingCode' });
      },
    );
  };
  return (
    <form
      ref={formRef}
      className="ts-form"
      aria-label="Prihlásenie do T3 Code"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConnectInput
        label="Adresa T3 servera"
        name="serverUrl"
        placeholder="https://t3.priklad.sk"
        inputMode="url"
        value={values.serverUrl}
        error={errors.serverUrl}
        disabled={signIn.isPending}
        onChange={(event) => {
          setTypedUrl(event.target.value);
        }}
      />
      <ConnectInput
        label="Párovací kód"
        name="pairingCode"
        type="password"
        value={values.pairingCode}
        error={errors.pairingCode}
        disabled={signIn.isPending}
        onChange={(event) => {
          setEntered((current) => ({ ...current, pairingCode: event.target.value }));
        }}
      />
      {offersEdits ? (
        <SettingRow
          title="Povoliť úpravy vo vlastnej vetve"
          description="Bez toho môže agent len čítať a navrhovať."
        >
          <Switch
            label="Povoliť úpravy vo vlastnej vetve"
            checked={values.allowEdits}
            disabled={signIn.isPending}
            onChange={(allowEdits) => {
              setEntered((current) => ({ ...current, allowEdits }));
            }}
          />
        </SettingRow>
      ) : null}
      {failure === null ? null : (
        <p className="ts-err" role="alert">
          {failure.text}
        </p>
      )}
      <div className="ts-form-acts">
        <Button type="submit" variant="primary" disabled={signIn.isPending}>
          {signIn.isPending ? 'Prihlasujem…' : 'Prihlásiť'}
        </Button>
      </div>
    </form>
  );
}
