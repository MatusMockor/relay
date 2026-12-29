import type { T3Session, T3SessionStore } from '../contract';
import type { AccessTokenSource, Clock, SessionSource } from '../ports';
import { signInRequired } from '../t3/failures';
import { describeSession, type T3SessionStatus } from './session-status';

export class T3SessionService implements AccessTokenSource, SessionSource {
  constructor(
    private readonly store: T3SessionStore,
    private readonly clock: Clock,
  ) {}

  async status(): Promise<T3SessionStatus> {
    return describeSession(await this.store.load(), this.clock.now());
  }

  async current(): Promise<T3Session> {
    const session = await this.store.load();
    const { state } = describeSession(session, this.clock.now());
    if (session === null || state === 'expired') {
      throw signInRequired(`The T3 Code session is ${state}.`);
    }
    return session;
  }

  async accessToken(): Promise<string> {
    const session = await this.current();
    return session.accessToken;
  }
}
