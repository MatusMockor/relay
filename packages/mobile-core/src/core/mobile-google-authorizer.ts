import { ValidationError } from '@relay/engine';
import {
  type GoogleAuthorization,
  type GoogleAuthorizeOptions,
  type GoogleAuthorizer,
  OAuthCancelledError,
} from '@relay/local-runtime';
import { buildGoogleAuthUrl, createOAuthState, createPkcePair } from '@relay/mail-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { type AuthBrowseResult, AuthBrowseResultSchema } from '../protocol/platform-call';
import { readGoogleRedirect } from './google-redirect';
import { mobileGoogleClient } from './mobile-google-client';
import { type PlatformCalls, PlatformCallTimeoutError } from './platform-calls';

export const GOOGLE_SIGN_IN_TIMEOUT_MS = 300_000;

const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

interface Flight {
  readonly id: string;
  readonly url: string;
  readonly signal: AbortSignal | undefined;
}

export class MobileGoogleAuthorizer implements GoogleAuthorizer {
  constructor(
    private readonly config: MobileGoogleConfig,
    private readonly calls: PlatformCalls,
    private readonly timeoutMs = GOOGLE_SIGN_IN_TIMEOUT_MS,
  ) {}

  async authorize(options: GoogleAuthorizeOptions = {}): Promise<GoogleAuthorization> {
    const { redirectUri } = this.config;
    const pkce = createPkcePair();
    const state = createOAuthState();
    const url = buildGoogleAuthUrl({
      clientId: this.config.clientId,
      redirectUri,
      codeChallenge: pkce.codeChallenge,
      state,
      ...(options.loginHint === undefined ? {} : { loginHint: options.loginHint }),
      ...(this.config.authEndpoint === undefined ? {} : { authEndpoint: this.config.authEndpoint }),
      ...(options.scopes === undefined ? {} : { scopes: options.scopes }),
      ...(options.includeGrantedScopes === undefined
        ? {}
        : { includeGrantedScopes: options.includeGrantedScopes }),
    });
    const result = await this.browse({ id: createOAuthState(), url, signal: options.signal });
    if (result.type === 'cancel') {
      throw new OAuthCancelledError();
    }
    return {
      grant: {
        code: readGoogleRedirect(result.url, redirectUri, state),
        codeVerifier: pkce.codeVerifier,
        redirectUri,
      },
      config: await mobileGoogleClient(this.config).load(),
    };
  }

  private async browse(flight: Flight): Promise<AuthBrowseResult> {
    const { signal } = flight;
    if (isAborted(signal)) {
      throw new OAuthCancelledError();
    }
    const dismiss = () => {
      this.calls.call({ type: 'oauth.dismiss', flightId: flight.id }).catch(() => undefined);
    };
    signal?.addEventListener('abort', dismiss, { once: true });
    try {
      const value = await this.calls.call(
        {
          type: 'oauth.browse',
          flightId: flight.id,
          url: flight.url,
          redirectUri: this.config.redirectUri,
          ephemeral: this.config.ephemeralSession,
        },
        { timeoutMs: this.timeoutMs, ...(signal === undefined ? {} : { signal }) },
      );
      return parseBrowseResult(value);
    } catch (error) {
      if (isAborted(signal)) {
        throw new OAuthCancelledError();
      }
      if (error instanceof PlatformCallTimeoutError) {
        dismiss();
        throw new OAuthCancelledError();
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort', dismiss);
    }
  }
}

const parseBrowseResult = (value: unknown): AuthBrowseResult => {
  const parsed = AuthBrowseResultSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError('Unexpected platform result for oauth.browse');
  }
  return parsed.data;
};
