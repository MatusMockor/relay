import { z } from 'zod';
import { EmailAddressSchema } from './primitives';

export const GOOGLE_SIGN_IN_CANCELLED = 'Prihlásenie cez Google bolo zrušené';

export const GOOGLE_REDIRECT_PATH = '/oauth2redirect';

const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

export const GoogleIosClientIdSchema = z
  .string()
  .regex(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/);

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
});
export type MobileGoogleAuthorizeInput = z.infer<typeof MobileGoogleAuthorizeInputSchema>;
