import type { HermesAgentConfig } from '@relay/shared/domain';
import { AgentSourceError } from '../core/agent-source-error';
import type { HermesAuthClient } from './hermes-auth-client';
import type { HermesCredentials, HermesCredentialStore } from './hermes-credentials';

const SIGN_IN = 'Prihlás sa do Hermes v nastaveniach.';

const signInRequired = () => new AgentSourceError('signInRequired', SIGN_IN);

export class HermesTicketSource {
  private rejectedRefreshToken: string | null = null;

  constructor(
    private readonly auth: HermesAuthClient,
    private readonly credentials: HermesCredentialStore,
    private readonly config: HermesAgentConfig,
  ) {}

  async take(signal: AbortSignal): Promise<string> {
    const current = await this.signedIn();
    const ticket = await this.auth.ticket(current.accessToken, signal);
    if (ticket !== null) {
      return ticket;
    }
    const renewed = await this.renew(current);
    const retried = await this.auth.ticket(renewed.accessToken, signal);
    if (retried === null) {
      throw signInRequired();
    }
    return retried;
  }

  private async signedIn(): Promise<HermesCredentials> {
    const credentials = await this.credentials.get();
    if (credentials === null || credentials.baseUrl !== this.config.baseUrl) {
      throw signInRequired();
    }
    if (credentials.refreshToken === this.rejectedRefreshToken) {
      throw signInRequired();
    }
    return credentials;
  }

  private async renew(current: HermesCredentials): Promise<HermesCredentials> {
    const next = await this.auth
      .refresh(current, new AbortController().signal)
      .catch((error: unknown) => {
        if (error instanceof AgentSourceError && error.status === 'signInRequired') {
          this.rejectedRefreshToken = current.refreshToken;
        }
        throw error;
      });
    if (await this.credentials.replace(current, next)) {
      return next;
    }
    return this.signedIn();
  }
}
