import type { SecretStore } from '@relay/local-runtime';
import {
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  deleteItemAsync,
  getItemAsync,
  type SecureStoreOptions,
  setItemAsync,
} from 'expo-secure-store';
import { z } from 'zod';

const KEY_PREFIX = 'relay.';
const KEYCHAIN_OPTIONS: SecureStoreOptions = {
  keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const StoredValueSchema = z.string().nullable().catch(null);

const keychainKeyOf = (key: string): string =>
  `${KEY_PREFIX}${Array.from(new TextEncoder().encode(key), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')}`;

export class KeychainSecretStore implements SecretStore {
  private readonly chains = new Map<string, Promise<unknown>>();

  get(key: string): Promise<string | null> {
    return this.serialized(key, () => this.read(key));
  }

  set(key: string, value: string): Promise<void> {
    return this.serialized(key, () => setItemAsync(keychainKeyOf(key), value, KEYCHAIN_OPTIONS));
  }

  delete(key: string): Promise<void> {
    return this.serialized(key, () => deleteItemAsync(keychainKeyOf(key), KEYCHAIN_OPTIONS));
  }

  replace(key: string, expected: string, next: string): Promise<boolean> {
    return this.serialized(key, async () => {
      if ((await this.read(key)) !== expected) {
        return false;
      }
      await setItemAsync(keychainKeyOf(key), next, KEYCHAIN_OPTIONS);
      return true;
    });
  }

  private async read(key: string): Promise<string | null> {
    return StoredValueSchema.parse(await getItemAsync(keychainKeyOf(key), KEYCHAIN_OPTIONS));
  }

  private serialized<Value>(key: string, work: () => Promise<Value>): Promise<Value> {
    const previous = this.chains.get(key) ?? Promise.resolve();
    const current = previous.then(work, work);
    const settled = current.then(
      () => undefined,
      () => undefined,
    );
    this.chains.set(key, settled);
    void settled.then(() => {
      if (this.chains.get(key) === settled) {
        this.chains.delete(key);
      }
    });
    return current;
  }
}
