import type { AccountId, MailAccount } from '@relay/shared';

export interface GoogleSignInRequest {
  readonly loginHint?: string;
  readonly accountId?: AccountId;
}

export interface GoogleSignIn {
  signIn(input: GoogleSignInRequest): Promise<MailAccount>;
  cancel(): Promise<void>;
}
