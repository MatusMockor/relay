import { readIdTokenPayload } from './google-id-token';
import { GoogleIdTokenIdentitySchema } from './google-token-response';

export interface GoogleIdentity {
  readonly subject: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly audience: readonly string[];
  readonly issuer: string | null;
  readonly expiresAt: Date | null;
}

const audienceOf = (audience: string | readonly string[] | undefined): readonly string[] => {
  if (audience === undefined) {
    return [];
  }
  if (typeof audience === 'string') {
    return [audience];
  }
  return audience;
};

export const readIdTokenIdentity = (idToken: string | undefined): GoogleIdentity | null => {
  const claims = GoogleIdTokenIdentitySchema.safeParse(readIdTokenPayload(idToken));
  if (!claims.success) {
    return null;
  }
  const { sub, email, email_verified: emailVerified, aud, iss, exp } = claims.data;
  return {
    subject: sub,
    email: email ?? null,
    emailVerified: emailVerified === true,
    audience: audienceOf(aud),
    issuer: iss ?? null,
    expiresAt: exp === undefined ? null : new Date(exp * 1000),
  };
};
