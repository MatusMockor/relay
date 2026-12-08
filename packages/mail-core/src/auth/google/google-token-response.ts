import { z } from 'zod';

export const GoogleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  token_type: z.string(),
  scope: z.string().optional(),
  refresh_token: z.string().min(1).optional(),
  id_token: z.string().min(1).optional(),
});
export type GoogleTokenResponse = z.infer<typeof GoogleTokenResponseSchema>;

export const GoogleTokenErrorSchema = z.object({
  error: z.string(),
  error_description: z.string().optional(),
});

export const GoogleIdTokenClaimsSchema = z.object({
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  sub: z.string().optional(),
});

export const GoogleIdTokenIdentitySchema = z.object({
  sub: z.string().min(1),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  aud: z.union([z.string(), z.array(z.string())]).optional(),
  iss: z.string().optional(),
  exp: z.number().optional(),
});
export type GoogleIdTokenIdentityClaims = z.infer<typeof GoogleIdTokenIdentitySchema>;
