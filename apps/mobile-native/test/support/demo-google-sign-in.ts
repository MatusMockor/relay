import { type MailClient, MailClientError } from '@relay/client';
import type { MailAccount } from '@relay/shared';
import type {
  GoogleSignIn,
  GoogleSignInRequest,
} from '../../src/features/accounts/google/google-sign-in';

const missingAccount = (): MailClientError =>
  new MailClientError({ code: 'not_found', message: 'Account not found' });

export class DemoGoogleSignIn implements GoogleSignIn {
  readonly requests: GoogleSignInRequest[] = [];

  constructor(private readonly client: MailClient) {}

  signIn(request: GoogleSignInRequest): Promise<MailAccount> {
    this.requests.push(request);
    return this.client
      .listAccounts()
      .then(
        (accounts) =>
          accounts.find((account) => account.id === request.accountId) ??
          Promise.reject(missingAccount()),
      );
  }

  cancel(): Promise<void> {
    return Promise.resolve();
  }
}
