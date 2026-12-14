import { EmailAddressSchema, type MailAccount } from '@relay/shared';
import { useCallback, useState } from 'react';
import { useAppServices } from '../../../app/app-services';
import type { AddAccountOrigin } from '../../../navigation/routes';
import { useFinishAccountAdd } from '../finish-account-add';
import { useGateReleased } from '../registration-gate';
import type { GoogleSignInRequest } from './google-sign-in';
import { googleSignInProblem } from './google-sign-in-problem';
import { SIGN_IN_BUSY, useSignInFlight } from './use-sign-in-flight';

export interface GoogleSignInState {
  readonly start: (loginHint?: string) => void;
  readonly busy: boolean;
  readonly problem: string | null;
}

const requestOf = (loginHint: string | undefined): GoogleSignInRequest => {
  const parsed = EmailAddressSchema.safeParse(loginHint?.trim());
  return parsed.success ? { loginHint: parsed.data } : {};
};

export const useGoogleSignIn = (origin: AddAccountOrigin): GoogleSignInState => {
  const { google } = useAppServices();
  const flight = useSignInFlight();
  const finishAccountAdd = useFinishAccountAdd(origin);
  const [refused, setRefused] = useState(false);
  useGateReleased(
    useCallback(() => {
      setRefused(false);
    }, []),
  );

  const start = (loginHint?: string) => {
    const claimed = flight.run(async () => {
      let account: MailAccount;
      try {
        account = await google.signIn(requestOf(loginHint));
      } catch (error) {
        return googleSignInProblem(error);
      }
      await flight.refreshLists();
      finishAccountAdd(flight.navigation, account.id, flight.owns);
      return null;
    });
    setRefused(!claimed);
  };

  return { start, busy: flight.busy, problem: refused ? SIGN_IN_BUSY : flight.problem };
};
