import { ProviderError, ValidationError } from '@relay/engine';
import { GOOGLE_TOKEN_ENDPOINT } from '@relay/mail-core';
import type { TokenEndpoint, TokenGrant, TokenHttpResponse } from '@relay/mobile-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { z } from 'zod';
import {
  relayTokenPost,
  type TokenPost,
  type TokenPostReply,
} from '../../modules/relay-worker-glue/token-post';

export const TOKEN_REQUEST_TIMEOUT_MS = 12_000;

const FAILURE_REASONS: Record<Extract<TokenPostReply, { failure: string }>['failure'], string> = {
  redirect: 'redirect',
  network: 'ENETUNREACH',
  timeout: 'ETIMEDOUT',
  too_large: 'too_large',
};

const JsonBodySchema = z.json().catch(null);

const failed = (reason: string): ProviderError =>
  new ProviderError(`Google token request failed: ${reason}`);

const encodeForm = (form: Readonly<Record<string, string>>): string =>
  Object.entries(form)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

const isRedirect = (status: number): boolean => status >= 300 && status < 400;

export class NativeTokenEndpoint implements TokenEndpoint {
  constructor(
    private readonly config: MobileGoogleConfig,
    private readonly tokenPost: TokenPost = relayTokenPost,
  ) {}

  async post(grant: TokenGrant): Promise<TokenHttpResponse> {
    const reply = await this.tokenPost(
      this.config.tokenEndpoint ?? GOOGLE_TOKEN_ENDPOINT,
      encodeForm(this.formOf(grant)),
      TOKEN_REQUEST_TIMEOUT_MS,
    );
    if ('failure' in reply) {
      throw failed(FAILURE_REASONS[reply.failure]);
    }
    if (isRedirect(reply.status)) {
      throw failed(FAILURE_REASONS.redirect);
    }
    return { status: reply.status, body: JsonBodySchema.parse(jsonOf(reply.body)) };
  }

  private formOf(grant: TokenGrant): Record<string, string> {
    const clientId = this.config.clientId;
    if (grant.grant === 'refresh_token') {
      return {
        client_id: clientId,
        grant_type: 'refresh_token',
        refresh_token: grant.refreshToken,
      };
    }
    if (grant.redirectUri !== this.config.redirectUri) {
      throw new ValidationError('Google token request is not allowed');
    }
    return {
      client_id: clientId,
      grant_type: 'authorization_code',
      code: grant.code,
      code_verifier: grant.codeVerifier,
      redirect_uri: grant.redirectUri,
    };
  }
}
