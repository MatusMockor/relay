import { followAuthRedirect } from '@relay/config/test-infra';
import { buildGoogleAuthUrl, createOAuthState, createPkcePair } from '@relay/mail-core';
import { expect } from 'vitest';
import type {
  GoogleAuthorization,
  GoogleAuthorizeOptions,
  GoogleAuthorizer,
} from '../../src/oauth/google-authorizer';
import type { GoogleClientConfig } from '../../src/oauth/google-client-config-source';

export class RedirectGoogleAuthorizer implements GoogleAuthorizer {
  readonly calls: GoogleAuthorizeOptions[] = [];

  constructor(
    private readonly config: GoogleClientConfig,
    private readonly redirectUri: string,
  ) {}

  async authorize(options: GoogleAuthorizeOptions = {}): Promise<GoogleAuthorization> {
    this.calls.push(options);
    const { codeVerifier, codeChallenge } = createPkcePair();
    const url = buildGoogleAuthUrl({
      clientId: this.config.clientId,
      redirectUri: this.redirectUri,
      codeChallenge,
      state: createOAuthState(),
      ...(this.config.authEndpoint === undefined ? {} : { authEndpoint: this.config.authEndpoint }),
      ...(options.scopes === undefined ? {} : { scopes: options.scopes }),
      ...(options.loginHint === undefined ? {} : { loginHint: options.loginHint }),
    });
    const result = await followAuthRedirect(url, this.redirectUri);
    expect(result.type).toBe('success');
    const code = result.type === 'success' ? new URL(result.url).searchParams.get('code') : null;
    expect(code).not.toBeNull();
    return {
      grant: { code: code ?? '', codeVerifier, redirectUri: this.redirectUri },
      config: this.config,
    };
  }
}
