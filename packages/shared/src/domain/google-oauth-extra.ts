import { z } from 'zod';
import { GoogleIosClientIdSchema } from './google-ios-client-id';

const LOOPBACK_HOSTNAME = /^(localhost|127\.0\.0\.1|\[::1\])$/;

const LoopbackHttpUrlSchema = z.url({ protocol: /^http$/, hostname: LOOPBACK_HOSTNAME });

export const GoogleOAuthExtraSchema = z.object({
  googleOAuth: z.object({ iosClientId: GoogleIosClientIdSchema }),
});
export type GoogleOAuthExtra = z.infer<typeof GoogleOAuthExtraSchema>;

export const E2eGoogleExtraSchema = z.object({
  e2eGoogle: z.object({
    authEndpoint: LoopbackHttpUrlSchema,
    tokenEndpoint: LoopbackHttpUrlSchema,
  }),
});
export type E2eGoogleExtra = z.infer<typeof E2eGoogleExtraSchema>;
