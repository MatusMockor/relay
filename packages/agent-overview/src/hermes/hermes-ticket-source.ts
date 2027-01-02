import { AgentSourceError } from '../core/agent-source-error';
import type { HermesAuthClient } from './hermes-auth-client';
import type { HermesSession } from './hermes-session';

export interface HermesTickets {
  ensureSignedIn(): Promise<void>;
  take(signal: AbortSignal): Promise<string>;
}

export class HermesTicketSource implements HermesTickets {
  constructor(
    private readonly auth: HermesAuthClient,
    private readonly session: HermesSession,
    private readonly baseUrl: string,
  ) {}

  async ensureSignedIn(): Promise<void> {
    await this.session.current(this.baseUrl);
  }

  async take(signal: AbortSignal): Promise<string> {
    const current = await this.session.current(this.baseUrl);
    const ticket = await this.auth.ticket(current.accessToken, signal);
    if (ticket !== null) {
      return ticket;
    }
    if (signal.aborted) {
      throw new AgentSourceError('offline', 'Čítanie z Hermes bolo zrušené.');
    }
    const renewed = await this.session.renew(this.auth, current);
    const retried = await this.auth.ticket(renewed.accessToken, signal);
    if (retried === null) {
      throw new AgentSourceError('signInRequired', 'Prihlás sa do Hermes v nastaveniach.');
    }
    return retried;
  }
}
