import type { T3Session, T3SessionStore } from '@relay/agent-launch';

export class MemoryT3SessionStore implements T3SessionStore {
  constructor(private session: T3Session | null) {}

  load(): Promise<T3Session | null> {
    return Promise.resolve(this.session);
  }

  save(session: T3Session): Promise<void> {
    this.session = session;
    return Promise.resolve();
  }

  clear(): Promise<void> {
    this.session = null;
    return Promise.resolve();
  }

  replace(session: T3Session | null): void {
    this.session = session;
  }
}
