import { MailClientError } from '@relay/client';
import { unwrap } from '@relay/client/local';
import type { RelayBridge } from '@relay/shared';
import type { GoogleSignIn } from '../features/accounts/google/google-sign-in';

const unexpectedResult = (): MailClientError =>
  new MailClientError({
    code: 'internal',
    message: 'Prihlásenie cez Google vrátilo neočakávanú odpoveď',
  });

export const coreGoogleSignIn = (bridge: RelayBridge): GoogleSignIn => ({
  signIn: async ({ loginHint }) => {
    const result = await unwrap(
      bridge.invoke('oauth.google.authorize', {
        mode: 'local',
        ...(loginHint === undefined ? {} : { loginHint }),
      }),
    );
    if (result.mode !== 'local') {
      throw unexpectedResult();
    }
    return result.account;
  },
  cancel: async () => {
    await unwrap(bridge.invoke('oauth.google.cancel'));
  },
});
