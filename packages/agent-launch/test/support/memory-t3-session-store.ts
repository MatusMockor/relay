import type { T3Session, T3SessionStore } from '../../src';

export class MemoryT3SessionStore implements T3SessionStore {
  private session: T3Session | null;

  constructor(session: T3Session | null = null) {
    this.session = structuredClone(session);
  }

  load(): Promise<T3Session | null> {
    return Promise.resolve(structuredClone(this.session));
  }

  save(session: T3Session): Promise<void> {
    this.session = structuredClone(session);
    return Promise.resolve();
  }

  clear(): Promise<void> {
    this.session = null;
    return Promise.resolve();
  }
}
