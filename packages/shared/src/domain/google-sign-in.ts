import { z } from 'zod';
import { GoogleIosClientIdSchema } from './google-ios-client-id';
import { AccountIdSchema } from './ids';
import { EmailAddressSchema } from './primitives';

export const GOOGLE_SIGN_IN_CANCELLED = 'Prihlásenie cez Google bolo zrušené';

export const GOOGLE_SIGN_IN_NOT_CONFIGURED =
  'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.';

export const GOOGLE_SIGN_IN_DENIED = 'Prístup k pošte v Google účte nebol povolený.';

export const GOOGLE_SIGN_IN_INVALID = 'Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.';

export const GOOGLE_IDENTITY_UNVERIFIED = 'Google nepotvrdil, ktorý účet si použil. Skús to znova.';

export const GOOGLE_ACCOUNT_MISMATCH = 'Prihlásil si sa iným Google účtom.';

export const GOOGLE_REDIRECT_PATH = '/oauth2redirect';

const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

export const googleIosRedirectUri = (clientId: string): string =>
  `com.googleusercontent.apps.${clientId.slice(0, -GOOGLE_CLIENT_ID_SUFFIX.length)}:${GOOGLE_REDIRECT_PATH}`;

export const MobileGoogleConfigSchema = z.strictObject({
  clientId: GoogleIosClientIdSchema,
  redirectUri: z.string().min(1),
  authEndpoint: z.url().optional(),
  tokenEndpoint: z.url().optional(),
  ephemeralSession: z.boolean(),
});
export type MobileGoogleConfig = z.infer<typeof MobileGoogleConfigSchema>;

export const MobileGoogleAuthorizeInputSchema = z.strictObject({
  mode: z.literal('local'),
  loginHint: EmailAddressSchema.optional(),
  accountId: AccountIdSchema.optional(),
});
export type MobileGoogleAuthorizeInput = z.infer<typeof MobileGoogleAuthorizeInputSchema>;
