export class MemoryCredentials<Credentials> {
  constructor(public current: Credentials | null = null) {}

  get(): Promise<Credentials | null> {
    return Promise.resolve(this.current);
  }

  set(credentials: Credentials): Promise<void> {
    this.current = credentials;
    return Promise.resolve();
  }

  replace(expected: Credentials, next: Credentials): Promise<boolean> {
    if (JSON.stringify(this.current) !== JSON.stringify(expected)) {
      return Promise.resolve(false);
    }
    this.current = next;
    return Promise.resolve(true);
  }

  delete(): Promise<void> {
    this.current = null;
    return Promise.resolve();
  }
}
