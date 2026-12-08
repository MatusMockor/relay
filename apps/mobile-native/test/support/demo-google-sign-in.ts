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
  refusal: MailClientError | null = null;
  private gate: Promise<void> = Promise.resolve();
  private openGate: () => void = () => undefined;

  constructor(private readonly client: MailClient) {}

  hold(): void {
    this.gate = new Promise<void>((resolve) => {
      this.openGate = resolve;
    });
  }

  release(): void {
    this.openGate();
    this.gate = Promise.resolve();
  }

  signIn(request: GoogleSignInRequest): Promise<MailAccount> {
    this.requests.push(request);
    return this.gate.then(() => this.answer(request));
  }

  cancel(): Promise<void> {
    return Promise.resolve();
  }

  private answer(request: GoogleSignInRequest): Promise<MailAccount> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    return this.client
      .listAccounts()
      .then(
        (accounts) =>
          accounts.find((account) => account.id === request.accountId) ??
          Promise.reject(missingAccount()),
      );
  }
}
