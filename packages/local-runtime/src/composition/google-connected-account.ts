import { ValidationError } from '@relay/engine';
import type { GoogleCodeExchangeResult, GoogleIdentity } from '@relay/mail-core';
import { EmailAddressSchema, type OAuthCredentials } from '@relay/shared/domain';
import { GoogleIdentityUnverifiedError } from '../oauth/oauth-errors';

export interface ConnectedGoogleAccount {
  readonly email: string;
  readonly credentials: OAuthCredentials;
}

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

export const hintedAccount = (
  exchanged: GoogleCodeExchangeResult,
  loginHint: string | undefined,
): ConnectedGoogleAccount => {
  const email = exchanged.email ?? loginHint ?? null;
  if (email === null) {
    throw new ValidationError('Google nevrátil e-mailovú adresu účtu');
  }
  return { email, credentials: exchanged.credentials };
};

const isTrusted = (identity: GoogleIdentity, clientId: string, now: Date): boolean =>
  identity.audience.length > 0 &&
  identity.audience.every((audience) => audience === clientId) &&
  identity.emailVerified &&
  identity.issuer !== null &&
  GOOGLE_ISSUERS.has(identity.issuer) &&
  identity.expiresAt !== null &&
  identity.expiresAt.getTime() > now.getTime();

export const verifiedAccount = (
  exchanged: GoogleCodeExchangeResult,
  clientId: string,
  now: Date,
): ConnectedGoogleAccount => {
  const { identity } = exchanged;
  const email = EmailAddressSchema.safeParse(identity?.email);
  if (identity === null || !email.success || !isTrusted(identity, clientId, now)) {
    throw new GoogleIdentityUnverifiedError();
  }
  return {
    email: email.data,
    credentials: { ...exchanged.credentials, subject: identity.subject },
  };
};
