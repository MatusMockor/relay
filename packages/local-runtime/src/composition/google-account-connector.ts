import type { Clock, EngineServices } from '@relay/engine';
import { grantsGoogleCalendar, ValidationError } from '@relay/engine';
import {
  exchangeGoogleCode,
  type GoogleCodeExchangeResult,
  type TokenTransport,
} from '@relay/mail-core';
import type { MailAccount, OAuthCredentials, UserId } from '@relay/shared/domain';
import type { GoogleAuthorization } from '../oauth/google-authorizer';
import { GoogleIdentityUnverifiedError, OAuthCancelledError } from '../oauth/oauth-errors';
import type { GoogleAccountConnector } from '../oauth/google-oauth-coordinator';

export interface GoogleAccountConnectorOptions {
  readonly verifyConnection: boolean;
  readonly requireVerifiedIdentity: boolean;
  readonly transport: TokenTransport;
  readonly clock: Clock;
}

interface ConnectedGoogleAccount {
  readonly email: string;
  readonly credentials: OAuthCredentials;
}

export class EngineGoogleAccountConnector implements GoogleAccountConnector {
  constructor(
    private readonly services: Pick<EngineServices, 'accounts' | 'googleCalendar'>,
    private readonly userId: UserId,
    private readonly options: GoogleAccountConnectorOptions,
  ) {}

  async connect(
    authorization: GoogleAuthorization,
    loginHint: string | undefined,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    try {
      return await this.register(authorization, loginHint, signal);
    } catch (error) {
      if (signal.aborted) {
        throw new OAuthCancelledError();
      }
      throw error;
    }
  }

  private async register(
    authorization: GoogleAuthorization,
    loginHint: string | undefined,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    const { grant, config } = authorization;
    const exchanged = await exchangeGoogleCode({
      config,
      code: grant.code,
      codeVerifier: grant.codeVerifier,
      redirectUri: grant.redirectUri,
      now: this.options.clock.now(),
      transport: this.options.transport,
    });
    if (signal.aborted) {
      throw new OAuthCancelledError();
    }
    const { email, credentials } = this.options.requireVerifiedIdentity
      ? verifiedAccount(exchanged, config.clientId)
      : hintedAccount(exchanged, loginHint);
    const account = await this.services.accounts.createOAuth(this.userId, {
      provider: 'gmail',
      email,
      credentials,
      verify: this.options.verifyConnection,
      signal,
    });
    if (grantsGoogleCalendar(credentials.scope)) {
      await this.services.googleCalendar
        .connect(this.userId, { email: account.email, credentials })
        .catch(() => undefined);
    }
    return account;
  }
}

const hintedAccount = (
  exchanged: GoogleCodeExchangeResult,
  loginHint: string | undefined,
): ConnectedGoogleAccount => {
  const email = exchanged.email ?? loginHint ?? null;
  if (email === null) {
    throw new ValidationError('Google nevrátil e-mailovú adresu účtu');
  }
  return { email, credentials: exchanged.credentials };
};

const verifiedAccount = (
  exchanged: GoogleCodeExchangeResult,
  clientId: string,
): ConnectedGoogleAccount => {
  const { identity } = exchanged;
  const audienceMatches =
    identity !== null &&
    identity.audience.length > 0 &&
    identity.audience.every((audience) => audience === clientId);
  if (!audienceMatches || !identity.emailVerified || identity.email === null) {
    throw new GoogleIdentityUnverifiedError();
  }
  return {
    email: identity.email,
    credentials: { ...exchanged.credentials, subject: identity.subject },
  };
};
