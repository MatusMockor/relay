import { randomBytes } from 'node:crypto';
import { followAuthRedirect, testInfra } from '@relay/config/test-infra';
import { createDevRoutes, type DevRoutes } from '@relay/react-native-node/sockets';
import { googleIosRedirectUri, type MobileGoogleConfig } from '@relay/shared/domain';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { expect } from 'vitest';
import type { AuthBrowseResult } from '../../src/protocol/platform-call';
import type { TokenGrant, TokenHttpResponse } from '../../src/protocol/token-grant';
import type { AuthBrowser, TokenEndpoint } from '../../src/rn/google-platform';
import type { BrowseRecord } from './google-services';

const { greenmail } = testInfra;

export const GOOGLE_TEST_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';

export interface GoogleMailbox {
  readonly email: string;
  readonly account: GreenMailAccount;
  issueAccessToken(): Promise<string>;
  remove(): Promise<void>;
}

const removeUser = async (email: string): Promise<void> => {
  await fetch(`${greenmail.apiUrl}/api/user/${encodeURIComponent(email)}`, { method: 'DELETE' });
};

export const createGoogleMailbox = (): GoogleMailbox => {
  const email = `gmail-${randomBytes(6).toString('hex')}@relay.test`;
  let password = '';
  return {
    email,
    get account(): GreenMailAccount {
      return {
        email,
        password,
        host: greenmail.host,
        imapPort: greenmail.imapPort,
        smtpPort: greenmail.smtpPort,
        remove: () => removeUser(email),
      };
    },
    issueAccessToken: async () => {
      password = `ya29-${randomBytes(12).toString('hex')}`;
      await removeUser(email);
      const response = await fetch(`${greenmail.apiUrl}/api/user`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, login: email, password }),
      });
      expect(response.status).toBe(200);
      return password;
    },
    remove: () => removeUser(email),
  };
};

export const gmailRoutes = (): DevRoutes =>
  createDevRoutes([
    {
      from: { host: 'imap.gmail.com', port: 993 },
      to: { host: greenmail.host, port: greenmail.imapsPort },
    },
    {
      from: { host: 'smtp.gmail.com', port: 465 },
      to: { host: greenmail.host, port: greenmail.smtpsPort },
    },
  ]);

export const googleTestConfig = (stub: {
  authUrl: string;
  tokenUrl: string;
}): MobileGoogleConfig => ({
  clientId: GOOGLE_TEST_CLIENT_ID,
  redirectUri: googleIosRedirectUri(GOOGLE_TEST_CLIENT_ID),
  authEndpoint: stub.authUrl,
  tokenEndpoint: stub.tokenUrl,
  ephemeralSession: true,
});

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
