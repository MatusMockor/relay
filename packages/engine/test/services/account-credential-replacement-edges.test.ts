import { describe, expect, it } from 'vitest';
import {
  REPLACED_EMAIL as EMAIL,
  seedGmailWithCredentials as gmailAccount,
  memoryAccountsOf as memoryAccounts,
  NEW_CREDENTIALS as NEW,
  OLD_CREDENTIALS as OLD,
  oauthCredentials as oauth,
  replaceCredentials as replace,
} from '../support/credential-replacement';
import { createTestEngine, USER_ID } from '../support/test-engine';

describe('AccountService credential replacement edges', () => {
  it('repairs a Gmail account whose stored credentials are missing', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    await engine.vault.delete(account.id);
    memoryAccounts(engine).failUpdate = 'disk full';

    await expect(replace(engine, account, NEW)).rejects.toThrow('disk full');
    expect(await engine.vault.get(account.id)).toBeNull();

    memoryAccounts(engine).failUpdate = null;
    const repaired = await replace(engine, account, NEW);

    expect(repaired.id).toBe(account.id);
    expect(await engine.vault.get(account.id)).toEqual(NEW);
  });

  it('refuses a replacement over stored password credentials', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const password = { kind: 'password', password: 'secret' } as const;
    await engine.vault.set(account.id, password);

    await expect(replace(engine, account, NEW)).rejects.toMatchObject({
      code: 'validation_failed',
      message: `${EMAIL} does not sign in with OAuth`,
    });

    expect(await engine.vault.get(account.id)).toEqual(password);
  });

  it('retries the write once when the stored credentials changed meanwhile', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const refreshed = oauth('old', { accessToken: 'access-refreshed' });
    engine.vault.beforeSetIfUnchanged = () => {
      engine.vault.beforeSetIfUnchanged = null;
      engine.vault.entries.set(account.id, refreshed);
    };

    await replace(engine, account, NEW);

    expect(await engine.vault.get(account.id)).toEqual(NEW);
  });

  it('gives up when the stored credentials keep changing', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    let refreshes = 0;
    engine.vault.beforeSetIfUnchanged = () => {
      refreshes += 1;
      engine.vault.entries.set(account.id, oauth('old', { accessToken: `access-${refreshes}` }));
    };

    await expect(replace(engine, account, NEW)).rejects.toMatchObject({
      code: 'provider_error',
      message: `Could not connect to ${EMAIL}: the stored credentials changed, try again`,
    });

    expect(refreshes).toBe(2);
    expect(await engine.vault.get(account.id)).toEqual(oauth('old', { accessToken: 'access-2' }));
  });

  it('keeps the original error when restoring the old credentials fails', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    await engine.vault.delete(account.id);
    memoryAccounts(engine).failUpdate = 'disk full';
    engine.vault.failDelete = 'keychain locked';

    await expect(replace(engine, account, NEW)).rejects.toThrow('disk full');
    expect(await engine.vault.get(account.id)).toEqual(NEW);
  });

  it('refuses other account changes together with a replacement', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const providersBefore = engine.providers.created.length;

    await expect(
      engine.services.accounts.update(
        USER_ID,
        account.id,
        { displayName: 'Iný' },
        { credentials: NEW },
      ),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    expect(engine.providers.created).toHaveLength(providersBefore);
    expect(await engine.vault.get(account.id)).toEqual(OLD);
    expect((await engine.services.accounts.require(USER_ID, account.id)).displayName).toBe(
      account.displayName,
    );
  });

  it('probes on a fresh account id each time', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);

    await replace(engine, account, NEW);
    await replace(engine, account, oauth('newer'));

    const probes = engine.sender.verified.map((entry) => entry.accountId);
    expect(probes).toHaveLength(2);
    expect(new Set([...probes, account.id]).size).toBe(3);
  });

  it('leaves no secret behind when a removal races the repair', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const accounts = memoryAccounts(engine);
    accounts.beforeDelete = async () => {
      accounts.beforeDelete = null;
      await replace(engine, account, NEW);
      expect(await engine.vault.get(account.id)).toEqual(NEW);
    };

    await engine.services.accounts.remove(USER_ID, account.id);

    expect(accounts.beforeDelete).toBeNull();
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toBeNull();
    expect(await engine.vault.get(account.id)).toBeNull();
  });

  it('keeps the original error when restoring existing credentials fails', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const accounts = memoryAccounts(engine);
    accounts.failUpdate = 'disk full';
    accounts.beforeUpdate = () => {
      engine.vault.failSetIfUnchanged = 'keychain locked';
      return Promise.resolve();
    };

    await expect(replace(engine, account, NEW)).rejects.toThrow('disk full');

    expect(await engine.vault.get(account.id)).toEqual(NEW);
  });
});
