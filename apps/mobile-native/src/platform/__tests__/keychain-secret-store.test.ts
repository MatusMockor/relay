import ExpoSecureStore from 'expo-secure-store/build/ExpoSecureStore';
import { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY } from 'expo-secure-store';
import { KeychainSecretStore } from '../keychain-secret-store';

interface NativeSecureStore {
  getValueWithKeyAsync: jest.Mock<Promise<string | null>, [string, unknown]>;
  setValueWithKeyAsync: jest.Mock<Promise<void>, [string, string, unknown]>;
  deleteValueWithKeyAsync: jest.Mock<Promise<void>, [string, unknown]>;
}

const nativeKeychain = (): { native: NativeSecureStore; items: Map<string, string> } => {
  const native = ExpoSecureStore as unknown as NativeSecureStore;
  const items = new Map<string, string>();
  native.getValueWithKeyAsync.mockImplementation((key) => Promise.resolve(items.get(key) ?? null));
  native.setValueWithKeyAsync.mockImplementation((value, key) => {
    items.set(key, value);
    return Promise.resolve();
  });
  native.deleteValueWithKeyAsync.mockImplementation((key) => {
    items.delete(key);
    return Promise.resolve();
  });
  return { native, items };
};

describe('KeychainSecretStore', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('encodes credentials/<id> keys into allowed Keychain characters and back', async () => {
    const { items } = nativeKeychain();
    const store = new KeychainSecretStore();

    await store.set('credentials/acc 1:ž', 'secret');

    const [storedKey] = [...items.keys()];
    expect(storedKey).toMatch(/^relay\.[0-9a-f]+$/);
    expect(await store.get('credentials/acc 1:ž')).toBe('secret');
    await store.delete('credentials/acc 1:ž');
    expect(await store.get('credentials/acc 1:ž')).toBeNull();
    expect(items.size).toBe(0);
  });

  it('replace returns false when the value changed', async () => {
    nativeKeychain();
    const store = new KeychainSecretStore();
    await store.set('credentials/a', 'one');

    expect(await store.replace('credentials/a', 'stale', 'two')).toBe(false);
    expect(await store.get('credentials/a')).toBe('one');
    expect(await store.replace('credentials/a', 'one', 'two')).toBe(true);
    expect(await store.get('credentials/a')).toBe('two');
  });

  it('serializes concurrent replaces of the same key', async () => {
    nativeKeychain();
    const store = new KeychainSecretStore();
    await store.set('credentials/a', 'one');

    const results = await Promise.all([
      store.replace('credentials/a', 'one', 'two'),
      store.replace('credentials/a', 'one', 'three'),
    ]);

    expect(results).toEqual([true, false]);
    expect(await store.get('credentials/a')).toBe('two');
  });

  it('passes AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY', async () => {
    const { native } = nativeKeychain();
    const store = new KeychainSecretStore();
    const options = { keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

    await store.set('credentials/a', 'one');
    await store.get('credentials/a');
    await store.delete('credentials/a');

    expect(native.setValueWithKeyAsync).toHaveBeenCalledWith(
      'one',
      expect.any(String),
      expect.objectContaining(options),
    );
    expect(native.getValueWithKeyAsync).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining(options),
    );
    expect(native.deleteValueWithKeyAsync).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining(options),
    );
  });

  it('deletes a missing key without an error', async () => {
    const { native, items } = nativeKeychain();
    const store = new KeychainSecretStore();

    await expect(store.delete('credentials/missing')).resolves.toBeUndefined();

    expect(native.deleteValueWithKeyAsync).toHaveBeenCalledTimes(1);
    expect(items.size).toBe(0);
    expect(await store.get('credentials/missing')).toBeNull();
  });

  it('rejects when the Keychain refuses the delete', async () => {
    const { native, items } = nativeKeychain();
    const store = new KeychainSecretStore();
    await store.set('credentials/a', 'one');
    native.deleteValueWithKeyAsync.mockRejectedValueOnce(
      new Error('User interaction is not allowed.'),
    );

    await expect(store.delete('credentials/a')).rejects.toThrow('User interaction is not allowed.');

    expect(items.size).toBe(1);
    expect(await store.get('credentials/a')).toBe('one');
  });

  it('treats a non-string Keychain value as missing', async () => {
    const { native } = nativeKeychain();
    native.getValueWithKeyAsync.mockResolvedValueOnce(42 as unknown as string);
    const store = new KeychainSecretStore();

    expect(await store.get('credentials/a')).toBeNull();
  });
});
