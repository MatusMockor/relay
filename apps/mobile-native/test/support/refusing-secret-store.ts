import { MemorySecretStore } from '@relay/local-runtime/testing';

export const credentialKeyOf = (accountId: string): string => `credentials/${accountId}`;

export const KEYCHAIN_REFUSED = 'Keychain odmietol zmazanie';

export class RefusingSecretStore extends MemorySecretStore {
  refuseDeleteOf: string | null = null;

  override delete(key: string): Promise<void> {
    if (key === this.refuseDeleteOf) {
      return Promise.reject(new Error(KEYCHAIN_REFUSED));
    }
    return super.delete(key);
  }
}
