import type { SecretStore } from '../../src/secrets/secret-store';

export class MemorySecretStore implements SecretStore {
  private readonly values = new Map<string, string>();

  keys(): string[] {
    return [...this.values.keys()];
  }

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.values.get(key) ?? null);
  }

  set(key: string, value: string): Promise<void> {
    this.values.set(key, value);
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    this.values.delete(key);
    return Promise.resolve();
  }

  replace(key: string, expected: string, next: string): Promise<boolean> {
    if (this.values.get(key) !== expected) {
      return Promise.resolve(false);
    }
    this.values.set(key, next);
    return Promise.resolve(true);
  }
}
