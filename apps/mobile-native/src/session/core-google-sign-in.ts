import { MailClientError } from '@relay/client';
import { unwrap } from '@relay/client/local';
import type { MobileGoogleAuthorizeInput, RelayBridge } from '@relay/shared';
import type { GoogleSignIn, GoogleSignInRequest } from '../features/accounts/google/google-sign-in';

const unexpectedResult = (): MailClientError =>
  new MailClientError({
    code: 'internal',
    message: 'Prihlásenie cez Google vrátilo neočakávanú odpoveď',
  });

const authorizeInputOf = ({
  loginHint,
  accountId,
}: GoogleSignInRequest): MobileGoogleAuthorizeInput => ({
  mode: 'local',
  ...(loginHint === undefined ? {} : { loginHint }),
  ...(accountId === undefined ? {} : { accountId }),
});

export const coreGoogleSignIn = (bridge: RelayBridge): GoogleSignIn => ({
  signIn: async (request) => {
    const result = await unwrap(bridge.invoke('oauth.google.authorize', authorizeInputOf(request)));
    if (result.mode !== 'local') {
      throw unexpectedResult();
    }
    return result.account;
  },
  cancel: async () => {
    await unwrap(bridge.invoke('oauth.google.cancel'));
  },
});
