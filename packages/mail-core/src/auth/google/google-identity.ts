import { readIdTokenClaims } from './google-id-token';

export interface GoogleIdentity {
  readonly subject: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly audience: readonly string[];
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
  const claims = readIdTokenClaims(idToken);
  const subject = claims?.sub ?? '';
  if (claims === null || subject === '') {
    return null;
  }
  return {
    subject,
    email: claims.email ?? null,
    emailVerified: claims.email_verified === true,
    audience: audienceOf(claims.aud),
  };
};
