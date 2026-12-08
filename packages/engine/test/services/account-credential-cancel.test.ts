import { describe, expect, it } from 'vitest';
import {
  REPLACED_EMAIL as EMAIL,
  seedGmailWithCredentials as gmailAccount,
  NEW_CREDENTIALS as NEW,
  OLD_CREDENTIALS as OLD,
  oauthCredentials as oauth,
} from '../support/credential-replacement';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const CANCELLED = {
  code: 'provider_error',
  message: `Replacing the credentials of ${EMAIL} was cancelled`,
};

const cancelOnRead = (engine: TestEngine, controller: AbortController, read: number) => {
  let reads = 0;
  engine.vault.beforeGet = () => {
    reads += 1;
    if (reads === read) {
      engine.vault.beforeGet = null;
      controller.abort();
    }
    return Promise.resolve();
  };
  return () => reads;
};

describe('AccountService credential replacement cancellation', () => {
  it('writes nothing when cancelled while the stored credentials are read', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const controller = new AbortController();
    const reads = cancelOnRead(engine, controller, 1);

    await expect(
      engine.services.accounts.update(
        USER_ID,
        account.id,
        {},
        { credentials: NEW, signal: controller.signal },
      ),
    ).rejects.toMatchObject(CANCELLED);

    expect(reads()).toBe(1);
    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('writes nothing when cancelled while the retry reads the stored credentials', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const refreshed = oauth('old', { accessToken: 'access-refreshed' });
    const controller = new AbortController();
    const reads = cancelOnRead(engine, controller, 2);
    engine.vault.beforeSetIfUnchanged = () => {
      engine.vault.beforeSetIfUnchanged = null;
      engine.vault.entries.set(account.id, refreshed);
    };

    await expect(
      engine.services.accounts.update(
        USER_ID,
        account.id,
        {},
        { credentials: NEW, signal: controller.signal },
      ),
    ).rejects.toMatchObject(CANCELLED);

    expect(reads()).toBe(2);
    expect(await engine.vault.get(account.id)).toEqual(refreshed);
  });
});
