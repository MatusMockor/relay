import { EmailAddressSchema } from '@relay/shared';
import { useAppServices } from '../../../app/app-services';
import type { AddAccountOrigin } from '../../../navigation/routes';
import { finishAccountAdd } from '../finish-account-add';
import type { GoogleSignInRequest } from './google-sign-in';
import { googleSignInProblem } from './google-sign-in-problem';
import { useSignInFlight } from './use-sign-in-flight';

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

  const start = (loginHint?: string) => {
    if (!flight.begin()) {
      return;
    }
    void google.signIn(requestOf(loginHint)).then(
      async () => {
        await flight.refreshLists();
        finishAccountAdd(flight.navigation, origin, flight.owns);
        flight.settle(null);
      },
      (error: unknown) => {
        flight.settle(googleSignInProblem(error));
      },
    );
  };

  return { start, busy: flight.busy, problem: flight.problem };
};
