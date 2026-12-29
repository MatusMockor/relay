import {
  type HermesCredentials,
  HermesCredentialsSchema,
  type HermesCredentialStore,
  type T3Credentials,
  T3CredentialsSchema,
  type T3CredentialStore,
} from '@relay/agent-overview';
import { parseJsonOrNull, type SecretStore } from '@relay/local-runtime';
import type { z } from 'zod';

class SecretStoreAgentCredentials<Credentials> {
  constructor(
    private readonly store: SecretStore,
    private readonly key: string,
    private readonly schema: z.ZodType<Credentials>,
  ) {}

  async get(): Promise<Credentials | null> {
    return this.parse(await this.store.get(this.key));
  }

  set(credentials: Credentials): Promise<void> {
    return this.store.set(this.key, this.serialize(credentials));
  }

  async replace(expected: Credentials, next: Credentials): Promise<boolean> {
    const raw = await this.store.get(this.key);
    const current = this.parse(raw);
    if (raw === null || current === null) {
      return false;
    }
    if (this.serialize(current) !== this.serialize(expected)) {
      return false;
    }
    return this.store.replace(this.key, raw, this.serialize(next));
  }

  delete(): Promise<void> {
    return this.store.delete(this.key);
  }

  private parse(raw: string | null): Credentials | null {
    if (raw === null) {
      return null;
    }
    const parsed = this.schema.safeParse(parseJsonOrNull(raw));
    return parsed.success ? parsed.data : null;
  }

  private serialize(credentials: Credentials): string {
    return JSON.stringify(this.schema.parse(credentials));
  }
}

export interface AgentCredentialStores {
  readonly t3: T3CredentialStore;
  readonly hermes: HermesCredentialStore;
}

export const createAgentCredentialStores = (store: SecretStore): AgentCredentialStores => ({
  t3: new SecretStoreAgentCredentials<T3Credentials>(store, 't3', T3CredentialsSchema),
  hermes: new SecretStoreAgentCredentials<HermesCredentials>(
    store,
    'hermes',
    HermesCredentialsSchema,
  ),
});
