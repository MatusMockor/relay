import type { OAuthGrant } from '@relay/shared/api';
import type { GoogleClientConfig } from './google-client-config-source';

export interface GoogleAuthorization {
  readonly grant: OAuthGrant & { readonly codeVerifier: string };
  readonly config: GoogleClientConfig;
}

export interface GoogleAuthorizeOptions {
  readonly loginHint?: string;
  readonly signal?: AbortSignal;
  readonly scopes?: readonly string[];
  readonly includeGrantedScopes?: boolean;
}

export interface GoogleAuthorizer {
  authorize(options?: GoogleAuthorizeOptions): Promise<GoogleAuthorization>;
}
