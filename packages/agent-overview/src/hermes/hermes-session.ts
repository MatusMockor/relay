import { AgentSourceError } from '../core/agent-source-error';
import type { HermesAuthClient } from './hermes-auth-client';
import type { HermesCredentials, HermesCredentialStore } from './hermes-credentials';

const signInRequired = () =>
  new AgentSourceError('signInRequired', 'Prihlás sa do Hermes v nastaveniach.');

interface Renewal {
  readonly refreshToken: string;
  readonly lifetime: AbortController;
  readonly result: Promise<HermesCredentials>;
}

export class HermesSession {
  private readonly renewals = new Set<Renewal>();
  private rejectedRefreshToken: string | null = null;

  constructor(private readonly credentials: HermesCredentialStore) {}

  async current(baseUrl: string): Promise<HermesCredentials> {
    const credentials = await this.credentials.get();
    if (credentials === null || credentials.baseUrl !== baseUrl) {
      throw signInRequired();
    }
    if (credentials.refreshToken === this.rejectedRefreshToken) {
      throw signInRequired();
    }
    return credentials;
  }

  renew(auth: HermesAuthClient, expired: HermesCredentials): Promise<HermesCredentials> {
    const running = [...this.renewals].find(
      ({ refreshToken, lifetime }) =>
        refreshToken === expired.refreshToken && !lifetime.signal.aborted,
    );
    if (running !== undefined) {
      return running.result;
    }
    const lifetime = new AbortController();
    const result = this.rotate(auth, expired, lifetime.signal).finally(() => {
      this.renewals.delete(renewal);
    });
    const renewal: Renewal = { refreshToken: expired.refreshToken, lifetime, result };
    this.renewals.add(renewal);
    return result;
  }

  abandon(): void {
    this.renewals.forEach(({ lifetime }) => {
      lifetime.abort();
    });
  }

  async settled(): Promise<void> {
    await Promise.allSettled([...this.renewals].map(({ result }) => result));
  }

  private async rotate(
    auth: HermesAuthClient,
    expired: HermesCredentials,
    signal: AbortSignal,
  ): Promise<HermesCredentials> {
    const stored = await this.current(expired.baseUrl);
    if (stored.refreshToken !== expired.refreshToken) {
      return stored;
    }
    const next = await auth.refresh(stored, signal).catch((error: unknown) => {
      if (error instanceof AgentSourceError && error.status === 'signInRequired') {
        this.rejectedRefreshToken = stored.refreshToken;
      }
      throw error;
    });
    if (await this.credentials.replace(stored, next)) {
      return next;
    }
    return this.current(expired.baseUrl);
  }
}
