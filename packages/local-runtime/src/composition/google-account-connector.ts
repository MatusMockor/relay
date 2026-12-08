import type { Clock, EngineServices } from '@relay/engine';
import { grantsGoogleCalendar, ValidationError } from '@relay/engine';
import {
  exchangeGoogleCode,
  type GoogleCodeExchangeResult,
  type TokenTransport,
} from '@relay/mail-core';
import {
  type AccountId,
  GOOGLE_ACCOUNT_MISMATCH,
  type MailAccount,
  type UserId,
} from '@relay/shared/domain';
import type { GoogleAuthorization } from '../oauth/google-authorizer';
import { OAuthCancelledError } from '../oauth/oauth-errors';
import type { GoogleAccountConnector } from '../oauth/google-oauth-coordinator';
import { hintedAccount, verifiedAccount } from './google-connected-account';

export interface GoogleAccountConnectorOptions {
  readonly verifyConnection: boolean;
  readonly requireVerifiedIdentity: boolean;
  readonly transport: TokenTransport;
  readonly clock: Clock;
}

export class EngineGoogleAccountConnector implements GoogleAccountConnector {
  constructor(
    private readonly services: Pick<EngineServices, 'accounts' | 'googleCalendar'>,
    private readonly userId: UserId,
    private readonly options: GoogleAccountConnectorOptions,
  ) {}

  connect(
    authorization: GoogleAuthorization,
    loginHint: string | undefined,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    return this.cancellable(signal, () => this.register(authorization, loginHint, signal));
  }

  reconnect(
    authorization: GoogleAuthorization,
    accountId: AccountId,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    return this.cancellable(signal, () => this.replace(authorization, accountId, signal));
  }

  private async cancellable(
    signal: AbortSignal,
    work: () => Promise<MailAccount>,
  ): Promise<MailAccount> {
    try {
      return await work();
    } catch (error) {
      if (signal.aborted) {
        throw new OAuthCancelledError();
      }
      throw error;
    }
  }

  private async replace(
    authorization: GoogleAuthorization,
    accountId: AccountId,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    const account = await this.services.accounts.require(this.userId, accountId);
    const exchanged = await this.exchange(authorization, signal);
    const { email, credentials } = verifiedAccount(
      exchanged,
      authorization.config.clientId,
      this.options.clock.now(),
    );
    if (email.toLowerCase() !== account.email.toLowerCase()) {
      throw new ValidationError(GOOGLE_ACCOUNT_MISMATCH);
    }
    return this.services.accounts.update(this.userId, accountId, {}, { credentials, signal });
  }

  private async exchange(
    authorization: GoogleAuthorization,
    signal: AbortSignal,
  ): Promise<GoogleCodeExchangeResult> {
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
    return exchanged;
  }

  private async register(
    authorization: GoogleAuthorization,
    loginHint: string | undefined,
    signal: AbortSignal,
  ): Promise<MailAccount> {
    const { config } = authorization;
    const exchanged = await this.exchange(authorization, signal);
    const { email, credentials } = this.options.requireVerifiedIdentity
      ? verifiedAccount(exchanged, config.clientId, this.options.clock.now())
      : hintedAccount(exchanged, loginHint);
    const account = await this.services.accounts.createOAuth(this.userId, {
      provider: 'gmail',
      email,
      credentials,
      verify: this.options.verifyConnection,
      signal,
    });
    await this.removeIfCancelled(account, signal);
    if (grantsGoogleCalendar(credentials.scope)) {
      await this.services.googleCalendar
        .connect(this.userId, { email: account.email, credentials })
        .catch(() => undefined);
    }
    return account;
  }

  private async removeIfCancelled(account: MailAccount, signal: AbortSignal): Promise<void> {
    if (!signal.aborted) {
      return;
    }
    await this.services.accounts.remove(this.userId, account.id);
    throw new OAuthCancelledError();
  }
}
