import type { MailAccount } from '@relay/shared';

export interface GoogleSignInRequest {
  readonly loginHint?: string;
}

export interface GoogleSignIn {
  signIn(input: GoogleSignInRequest): Promise<MailAccount>;
  cancel(): Promise<void>;
}
