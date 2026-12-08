import { GoogleSignInNotConfiguredError } from '../core/mobile-google-client';
import type { AuthBrowseResult } from '../protocol/platform-call';
import type { TokenGrant, TokenHttpResponse } from '../protocol/token-grant';

export interface AuthBrowser {
  browse(
    flightId: string,
    url: string,
    redirectUri: string,
    ephemeral: boolean,
  ): Promise<AuthBrowseResult>;
  dismiss(flightId: string): Promise<void>;
}

export interface TokenEndpoint {
  post(grant: TokenGrant): Promise<TokenHttpResponse>;
}

export const refusingAuthBrowser: AuthBrowser = {
  browse: () => Promise.reject(new GoogleSignInNotConfiguredError()),
  dismiss: () => Promise.resolve(),
};

export const refusingTokenEndpoint: TokenEndpoint = {
  post: () => Promise.reject(new GoogleSignInNotConfiguredError()),
};
