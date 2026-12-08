import { describe, expect, it } from 'vitest';
import {
  memoryAccountsOf as memoryAccounts,
  NEW_CREDENTIALS as NEW,
  seedGmailWithCredentials as gmailAccount,
} from '../support/credential-replacement';
import { seedAccount } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

describe('AccountService removal of a secret written meanwhile', () => {
  it('completes the removal when deleting the secret written meanwhile fails', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const { account: other } = await seedAccount(engine, {
      email: 'jana@work.test',
      isPrimary: false,
    });
    const accounts = memoryAccounts(engine);
    accounts.beforeDelete = () => {
      accounts.beforeDelete = null;
      engine.vault.entries.set(account.id, NEW);
      engine.vault.failDelete = 'keychain locked';
      return Promise.resolve();
    };

    await engine.services.accounts.remove(USER_ID, account.id);

    expect(accounts.beforeDelete).toBeNull();
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toBeNull();
    expect(engine.events.ofType('account.removed').map((event) => event.data.accountId)).toEqual([
      account.id,
    ]);
    expect((await engine.repositories.accounts.findById(USER_ID, other.id))?.isPrimary).toBe(true);
    expect(engine.logger.entries).toContainEqual({
      level: 'warn',
      message: 'Deleting the secret of a removed account failed',
      context: { accountId: account.id, error: 'keychain locked' },
    });
    expect(JSON.stringify(engine.logger.entries)).not.toContain(NEW.accessToken);
    expect(JSON.stringify(engine.logger.entries)).not.toContain(NEW.refreshToken);
  });
});
