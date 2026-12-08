import { z } from 'zod';

export const OAUTH_FIELD_MAX_LENGTH = 4096;

export const TOKEN_BODY_MAX_BYTES = 65_536;

export const OAuthFieldSchema = z.string().min(1).max(OAUTH_FIELD_MAX_LENGTH);

export const TokenGrantSchema = z.discriminatedUnion('grant', [
  z.strictObject({
    grant: z.literal('authorization_code'),
    code: OAuthFieldSchema,
    codeVerifier: OAuthFieldSchema,
    redirectUri: OAuthFieldSchema,
  }),
  z.strictObject({ grant: z.literal('refresh_token'), refreshToken: OAuthFieldSchema }),
]);
export type TokenGrant = z.infer<typeof TokenGrantSchema>;

const jsonByteLength = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).byteLength;

export const TokenHttpResponseSchema = z
  .strictObject({ status: z.number().int().min(100).max(599), body: z.json() })
  .refine(({ body }) => jsonByteLength(body) <= TOKEN_BODY_MAX_BYTES, 'body is too large');
export type TokenHttpResponse = z.infer<typeof TokenHttpResponseSchema>;
