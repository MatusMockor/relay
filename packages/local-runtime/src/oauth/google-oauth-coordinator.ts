import { ValidationError } from '@relay/engine';
import { googleScopesFor } from '@relay/mail-core';
import type { AccountId, MailAccount } from '@relay/shared/domain';
import type { GoogleAuthorizeInput, GoogleAuthorizeOutput } from '@relay/shared/ipc';
import type { GoogleAuthorization, GoogleAuthorizer } from './google-authorizer';
import { OAuthCancelledError } from './oauth-errors';
import { SingleFlightOAuth } from './single-flight-oauth';

export interface GoogleAccountConnector {
  connect(
    authorization: GoogleAuthorization,
    loginHint: string | undefined,
    signal: AbortSignal,
  ): Promise<MailAccount>;
  reconnect(
    authorization: GoogleAuthorization,
    accountId: AccountId,
    signal: AbortSignal,
  ): Promise<MailAccount>;
}

export interface GoogleOAuthCoordinatorOptions {
  readonly reconnect: boolean;
}

export type GoogleOAuthCoordinatorInput = GoogleAuthorizeInput & {
  readonly accountId?: AccountId;
};

export class GoogleOAuthCoordinator {
  constructor(
    private readonly flow: GoogleAuthorizer,
    private readonly localConnector: GoogleAccountConnector,
    private readonly options: GoogleOAuthCoordinatorOptions,
    private readonly flights: SingleFlightOAuth = new SingleFlightOAuth(),
  ) {}

  async authorize(input: GoogleOAuthCoordinatorInput): Promise<GoogleAuthorizeOutput> {
    if (input.accountId !== undefined && (!this.options.reconnect || input.mode !== 'local')) {
      throw new ValidationError('Signing in again to an existing account is not available here');
    }
    return this.flights.run((signal) => this.run(input, signal));
  }

  cancel(): void {
    this.flights.cancel();
  }

  shutdown(): Promise<void> {
    return this.flights.shutdown();
  }

  private async run(
    input: GoogleOAuthCoordinatorInput,
    signal: AbortSignal,
  ): Promise<GoogleAuthorizeOutput> {
    const authorization = await this.flow.authorize({
      signal,
      scopes: googleScopesFor({ mail: true, calendar: input.calendar === true }),
      ...(input.loginHint === undefined ? {} : { loginHint: input.loginHint }),
    });
    if (signal.aborted) {
      throw new OAuthCancelledError();
    }
    if (input.mode === 'synced') {
      return { mode: 'synced', grant: authorization.grant };
    }
    if (input.accountId !== undefined) {
      return {
        mode: 'local',
        account: await this.localConnector.reconnect(authorization, input.accountId, signal),
      };
    }
    return {
      mode: 'local',
      account: await this.localConnector.connect(authorization, input.loginHint, signal),
    };
  }
}
