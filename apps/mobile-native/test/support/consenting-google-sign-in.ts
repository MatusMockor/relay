import type { MailClient } from '@relay/client';
import type { MailAccount } from '@relay/shared';
import type { GoogleSignIn } from '../../src/features/accounts/google/google-sign-in';

export class ConsentingGoogleSignIn implements GoogleSignIn {
  constructor(
    private readonly client: MailClient,
    private readonly email: string,
  ) {}

  signIn(): Promise<MailAccount> {
    return this.client.createAccount({
      provider: 'imap',
      email: this.email,
      password: 'google-token',
      settings: {
        imap: { host: 'imap.gmail.com', port: 993, secure: true },
        smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
        username: this.email,
      },
    });
  }

  cancel(): Promise<void> {
    return Promise.resolve();
  }
}
