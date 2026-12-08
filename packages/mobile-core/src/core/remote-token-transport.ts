import { ValidationError } from '@relay/engine';
import { GOOGLE_TOKEN_ENDPOINT, type TokenTransport } from '@relay/mail-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { z } from 'zod';
import {
  OAuthFieldSchema,
  type TokenGrant,
  type TokenHttpResponse,
  TokenHttpResponseSchema,
} from '../protocol/token-grant';
import type { PlatformCalls } from './platform-calls';

const REFUSED = 'Google token request is not allowed';

const TokenFormSchema = z.discriminatedUnion('grant_type', [
  z.strictObject({
    client_id: z.string(),
    grant_type: z.literal('authorization_code'),
    code: OAuthFieldSchema,
    code_verifier: OAuthFieldSchema,
    redirect_uri: OAuthFieldSchema,
  }),
  z.strictObject({
    client_id: z.string(),
    grant_type: z.literal('refresh_token'),
    refresh_token: OAuthFieldSchema,
  }),
]);

export const tokenGrantOf = (
  url: string,
  form: Readonly<Record<string, string>>,
  config: MobileGoogleConfig,
): TokenGrant => {
  const parsed = TokenFormSchema.safeParse(form);
  if (url !== (config.tokenEndpoint ?? GOOGLE_TOKEN_ENDPOINT) || !parsed.success) {
    throw new ValidationError(REFUSED);
  }
  const fields = parsed.data;
  if (fields.client_id !== config.clientId) {
    throw new ValidationError(REFUSED);
  }
  if (fields.grant_type === 'refresh_token') {
    return { grant: 'refresh_token', refreshToken: fields.refresh_token };
  }
  if (fields.redirect_uri !== config.redirectUri) {
    throw new ValidationError(REFUSED);
  }
  return {
    grant: 'authorization_code',
    code: fields.code,
    codeVerifier: fields.code_verifier,
    redirectUri: fields.redirect_uri,
  };
};

export class RemoteTokenTransport implements TokenTransport {
  constructor(
    private readonly config: MobileGoogleConfig,
    private readonly calls: PlatformCalls,
  ) {}

  async postForm(url: string, form: Readonly<Record<string, string>>): Promise<TokenHttpResponse> {
    const grant = tokenGrantOf(url, form, this.config);
    const value = await this.calls.call({ type: 'oauth.token', grant });
    const parsed = TokenHttpResponseSchema.safeParse(value);
    if (!parsed.success) {
      throw new ValidationError('Unexpected platform result for oauth.token');
    }
    return parsed.data;
  }
}
