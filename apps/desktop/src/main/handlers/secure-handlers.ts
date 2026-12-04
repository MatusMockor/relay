import type { SecretStore } from '@relay/local-runtime';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';

export const createSecureHandlers = (store: SecretStore): IpcInvokeHandlers => ({
  'secure.get': async ({ key }) => ({ value: await store.get(key) }),
  'secure.set': async ({ key, value }) => {
    await store.set(key, value);
    return { ok: true };
  },
  'secure.delete': async ({ key }) => {
    await store.delete(key);
    return { ok: true };
  },
});
