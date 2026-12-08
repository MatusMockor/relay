import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import type { OAuthGrant } from '@relay/shared';
import type {
  GoogleSignIn,
  GoogleSignInRequest,
} from '../../src/features/accounts/google/google-sign-in';

const DEMO_GRANT: OAuthGrant = {
  code: 'demo',
  codeVerifier: null,
  redirectUri: 'http://127.0.0.1/oauth/demo',
};

export interface DemoGoogleSignIn extends GoogleSignIn {
  readonly requests: readonly GoogleSignInRequest[];
}

export const demoGoogleSignIn = (client: MailClient): DemoGoogleSignIn => {
  const requests: GoogleSignInRequest[] = [];
  return {
    requests,
    signIn: (input) => {
      requests.push(input);
      return client.createAccount({ provider: 'gmail', oauth: DEMO_GRANT });
    },
    cancel: () => Promise.resolve(),
  };
};

export interface HeldAccountClient {
  readonly client: MailClient;
  finish(): void;
  fail(error: Error): void;
}

type Outcome = { readonly error: Error } | null;

export const heldAccountClient = (
  demo: MailClient = createDemoMailClient({
    state: { ...buildDemoState(new Date()), accounts: [] },
  }),
): HeldAccountClient => {
  const gate: { settle: (outcome: Outcome) => void } = { settle: () => undefined };
  const outcome = new Promise<Outcome>((resolve) => {
    gate.settle = resolve;
  });
  return {
    client: {
      ...demo,
      createAccount: async (input) => {
        const settled = await outcome;
        if (settled !== null) {
          return Promise.reject(settled.error);
        }
        return demo.createAccount(input);
      },
    },
    finish: () => {
      gate.settle(null);
    },
    fail: (error) => {
      gate.settle({ error });
    },
  };
};
