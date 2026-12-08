import { ApiErrorBodySchema } from '@relay/shared/api';
import { z } from 'zod';
import { OAuthFieldSchema, TokenGrantSchema } from './token-grant';

export const DocumentNameSchema = z.enum(['device-settings']);
export type DocumentName = z.infer<typeof DocumentNameSchema>;

const SecretKeySchema = z.string().min(1);

const FlightIdSchema = z.string().min(1).max(128);

export const PlatformCallSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('secrets.get'), key: SecretKeySchema }),
  z.object({ type: z.literal('secrets.set'), key: SecretKeySchema, value: z.string() }),
  z.object({ type: z.literal('secrets.delete'), key: SecretKeySchema }),
  z.object({
    type: z.literal('secrets.replace'),
    key: SecretKeySchema,
    expected: z.string(),
    next: z.string(),
  }),
  z.object({ type: z.literal('document.read'), name: DocumentNameSchema }),
  z.object({ type: z.literal('document.write'), name: DocumentNameSchema, value: z.unknown() }),
  z.object({ type: z.literal('url.open'), url: z.string().min(1) }),
  z.strictObject({
    type: z.literal('oauth.browse'),
    flightId: FlightIdSchema,
    url: OAuthFieldSchema,
    redirectUri: OAuthFieldSchema,
    ephemeral: z.boolean(),
  }),
  z.strictObject({ type: z.literal('oauth.dismiss'), flightId: FlightIdSchema }),
  z.strictObject({ type: z.literal('oauth.token'), grant: TokenGrantSchema }),
]);
export type PlatformCall = z.infer<typeof PlatformCallSchema>;

export const AuthBrowseResultSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('success'), url: OAuthFieldSchema }),
  z.strictObject({ type: z.literal('cancel') }),
]);
export type AuthBrowseResult = z.infer<typeof AuthBrowseResultSchema>;

export const PlatformResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), value: z.unknown() }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);
export type PlatformResult = z.infer<typeof PlatformResultSchema>;
