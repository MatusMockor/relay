import type { T3Session, T3SessionStore } from '../contract';
import type { AccessTokenSource, Clock, SessionSource } from '../ports';
import { signInRequired } from '../t3/failures';
import { parseMcpUrl } from '../t3/mcp-url';
import { describeSession, type T3SessionStatus } from './session-status';

const USABLE: ReadonlySet<T3SessionStatus['state']> = new Set(['active', 'expiring']);

export interface T3SessionServiceOptions {
  mcpUrl: string;
  store: T3SessionStore;
  clock: Clock;
}

export class T3SessionService implements AccessTokenSource, SessionSource {
  private readonly resource: string;

  constructor(private readonly options: T3SessionServiceOptions) {
    this.resource = parseMcpUrl(options.mcpUrl).href;
  }

  async status(): Promise<T3SessionStatus> {
    return this.describe(await this.options.store.load());
  }

  async current(): Promise<T3Session> {
    const session = await this.options.store.load();
    const { state } = this.describe(session);
    if (session === null || !USABLE.has(state)) {
      throw signInRequired(`The T3 Code session is ${state}.`);
    }
    return session;
  }

  async accessToken(): Promise<string> {
    const session = await this.current();
    return session.accessToken;
  }

  private describe(session: T3Session | null): T3SessionStatus {
    return describeSession(session, this.resource, this.options.clock.now());
  }
}
