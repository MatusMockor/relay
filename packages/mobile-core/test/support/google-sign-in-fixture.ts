import { followAuthRedirect, gmailTestRoutes, testInfra } from '@relay/config/test-infra';
import { createDevRoutes, type DevRoutes } from '@relay/react-native-node/sockets';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { expect } from 'vitest';
import type { AuthBrowseResult } from '../../src/protocol/platform-call';
import type { TokenGrant, TokenHttpResponse } from '../../src/protocol/token-grant';
import type { AuthBrowser, TokenEndpoint } from '../../src/rn/google-platform';
import type { BrowseRecord } from './google-services';

export const gmailRoutes = (): DevRoutes => createDevRoutes(gmailTestRoutes(testInfra.greenmail));

export class RedirectAuthBrowser implements AuthBrowser {
  readonly browses: BrowseRecord[] = [];
  closesSheet = false;

  browse(
    flightId: string,
    url: string,
    redirectUri: string,
    ephemeral: boolean,
  ): Promise<AuthBrowseResult> {
    this.browses.push({ flightId, url, redirectUri, ephemeral });
    if (this.closesSheet) {
      return Promise.resolve({ type: 'cancel' });
    }
    return followAuthRedirect(url, redirectUri);
  }

  dismiss(): Promise<void> {
    return Promise.resolve();
  }
}

const formOf = (grant: TokenGrant, clientId: string): Record<string, string> => {
  if (grant.grant === 'refresh_token') {
    return { client_id: clientId, grant_type: 'refresh_token', refresh_token: grant.refreshToken };
  }
  return {
    client_id: clientId,
    grant_type: 'authorization_code',
    code: grant.code,
    code_verifier: grant.codeVerifier,
    redirect_uri: grant.redirectUri,
  };
};

export class FetchTokenEndpoint implements TokenEndpoint {
  constructor(private readonly config: MobileGoogleConfig) {}

  async post(grant: TokenGrant): Promise<TokenHttpResponse> {
    expect(grant.grant === 'refresh_token' || grant.redirectUri === this.config.redirectUri).toBe(
      true,
    );
    const response = await fetch(this.config.tokenEndpoint ?? '', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(formOf(grant, this.config.clientId)),
      redirect: 'error',
    });
    const body = (await response.json().catch(() => null)) as TokenHttpResponse['body'];
    return { status: response.status, body };
  }
}
