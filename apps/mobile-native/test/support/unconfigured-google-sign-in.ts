import { MailClientError } from '@relay/client';
import type { GoogleSignIn } from '../../src/features/accounts/google/google-sign-in';

export const unconfiguredGoogleSignIn: GoogleSignIn = {
  signIn: () =>
    Promise.reject(
      new MailClientError({
        code: 'validation_failed',
        message: 'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.',
      }),
    ),
  cancel: () => Promise.resolve(),
};
