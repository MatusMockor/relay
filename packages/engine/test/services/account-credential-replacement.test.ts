import {
  GOOGLE_ACCOUNT_MISMATCH,
  GOOGLE_IDENTITY_UNVERIFIED,
  type MailAccount,
  type OAuthCredentials,
} from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, seedAccount } from '../support/fixtures';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { MemoryAccountRepository } from '../support/memory/memory-account-repository';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const EMAIL = 'jana@gmail.com';

const oauth = (name: string, overrides: Partial<OAuthCredentials> = {}): OAuthCredentials => ({
  kind: 'oauth',
  provider: 'gmail',
  accessToken: `access-${name}`,
  refreshToken: `refresh-${name}`,
  expiresAt: '2026-11-15T11:00:00.000Z',
  scope: 'https://mail.google.com/ openid email',
  subject: 'google-sub-1',
  ...overrides,
});

const OLD = oauth('old');
const NEW = oauth('new');

const gmailAccount = async (engine: TestEngine, stored: OAuthCredentials = OLD) => {
  const seeded = await seedAccount(engine, { provider: 'gmail', email: EMAIL });
  await engine.vault.set(seeded.account.id, stored);
  return seeded;
};

const replace = (engine: TestEngine, account: MailAccount, replacement: OAuthCredentials) =>
  engine.services.accounts.update(USER_ID, account.id, {}, { credentials: replacement });

const current = (engine: TestEngine, account: MailAccount) =>
  engine.services.accounts.require(USER_ID, account.id);

const memoryAccounts = (engine: TestEngine): MemoryAccountRepository => {
  const accounts = engine.repositories.accounts;
  expect(accounts).toBeInstanceOf(MemoryAccountRepository);
  return accounts as MemoryAccountRepository;
};

const holdNextConnect = (server: FakeMailServer) => {
  const hold: { held: boolean; release: () => void } = { held: false, release: () => undefined };
  server.beforeNextConnect = () =>
    new Promise<void>((resolve) => {
      hold.held = true;
      hold.release = resolve;
    });
  return hold;
};

const probed = (engine: TestEngine, account: MailAccount): boolean =>
  engine.sender.verified.some((entry) => entry.accountId !== account.id);

describe('AccountService credential replacement', () => {
  it('replaces the credentials of a Gmail account', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1' });
    await engine.services.sync.syncAccount(USER_ID, account.id);
    server.refusedAccessTokens.add(OLD.accessToken);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    expect((await current(engine, account)).status).toBe('error');
    const threads = [...engine.db.tables.threads.keys()];
    expect(threads).toHaveLength(1);

    const updated = await replace(engine, account, NEW);

    expect(updated.id).toBe(account.id);
    expect(await engine.vault.get(account.id)).toEqual(NEW);
    expect([...engine.db.tables.threads.keys()]).toEqual(threads);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    expect(await current(engine, account)).toMatchObject({ status: 'connected', lastError: null });
  });

  it('verifies the new credentials, not the stored ones', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    server.refusedAccessTokens.add(OLD.accessToken);
    const providersBefore = engine.providers.created.length;
    const verifiedBefore = engine.sender.verified.length;

    await replace(engine, account, NEW);

    const seen = [
      ...engine.providers.created.slice(providersBefore),
      ...engine.sender.verified.slice(verifiedBefore),
    ];
    expect(seen).toHaveLength(2);
    for (const entry of seen) {
      expect(entry.accountId).not.toBe(account.id);
      expect(entry.credentials).toEqual(NEW);
    }
  });

  it('keeps the old credentials when the new ones do not connect', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    server.refusedAccessTokens.add(NEW.accessToken);

    await expect(replace(engine, account, NEW)).rejects.toMatchObject({
      code: 'provider_error',
      message: `Could not connect to ${EMAIL}: IMAP: Invalid credentials (Failure)`,
    });

    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('refuses a different Google subject', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);

    await expect(
      replace(engine, account, oauth('new', { subject: 'google-sub-2' })),
    ).rejects.toMatchObject({ code: 'validation_failed', message: GOOGLE_ACCOUNT_MISMATCH });

    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('refuses an unverified identity', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    const { subject: _subject, ...unverified } = NEW;
    const providersBefore = engine.providers.created.length;

    await expect(replace(engine, account, unverified)).rejects.toMatchObject({
      code: 'validation_failed',
      message: GOOGLE_IDENTITY_UNVERIFIED,
    });

    expect(engine.providers.created).toHaveLength(providersBefore);
    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('binds a legacy account by its verified email', async () => {
    const engine = createTestEngine();
    const { subject: _subject, ...legacy } = OLD;
    const { account } = await gmailAccount(engine, legacy);

    await replace(engine, account, NEW);

    expect(await engine.vault.get(account.id)).toEqual(NEW);
    expect(await engine.vault.get(account.id)).toMatchObject({ subject: 'google-sub-1' });
  });

  it('deletes the new secret when the account was removed meanwhile', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    server.beforeNextConnect = () => engine.services.accounts.remove(USER_ID, account.id);

    await expect(replace(engine, account, NEW)).rejects.toMatchObject({ code: 'not_found' });
    expect(await engine.vault.get(account.id)).toBeNull();

    const second = await gmailAccount(engine);
    const accounts = memoryAccounts(engine);
    accounts.beforeUpdate = async () => {
      accounts.beforeUpdate = null;
      await accounts.delete(USER_ID, second.account.id);
    };

    await expect(replace(engine, second.account, NEW)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await engine.vault.get(second.account.id)).toBeNull();
  });

  it('restores the old credentials when saving the account fails', async () => {
    const engine = createTestEngine();
    const { account } = await gmailAccount(engine);
    memoryAccounts(engine).failUpdate = 'disk full';

    await expect(replace(engine, account, NEW)).rejects.toThrow('disk full');

    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('keeps the success when a sync was running', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    server.refusedAccessTokens.add(OLD.accessToken);
    const hold = holdNextConnect(server);
    const syncing = engine.services.sync.syncAccount(USER_ID, account.id);
    await expect.poll(() => hold.held).toBe(true);

    const replacing = replace(engine, account, NEW);
    await expect.poll(() => probed(engine, account)).toBe(true);
    hold.release();
    await syncing;
    await replacing;

    expect(await current(engine, account)).toMatchObject({ status: 'error' });
    expect(await engine.vault.get(account.id)).toEqual(NEW);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    expect(await current(engine, account)).toMatchObject({ status: 'connected', lastError: null });
  });

  it('stops before the commit when cancelled', async () => {
    const engine = createTestEngine();
    const { account, server } = await gmailAccount(engine);
    const hold = holdNextConnect(server);
    const syncing = engine.services.sync.syncAccount(USER_ID, account.id);
    await expect.poll(() => hold.held).toBe(true);
    const controller = new AbortController();

    const replacing = engine.services.accounts.update(
      USER_ID,
      account.id,
      {},
      { credentials: NEW, signal: controller.signal },
    );
    await expect.poll(() => probed(engine, account)).toBe(true);
    controller.abort();
    hold.release();
    await syncing;

    await expect(replacing).rejects.toMatchObject({
      code: 'provider_error',
      message: `Replacing the credentials of ${EMAIL} was cancelled`,
    });
    expect(await engine.vault.get(account.id)).toEqual(OLD);
  });

  it('refuses a replacement for an IMAP account', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    const providersBefore = engine.providers.created.length;

    await expect(replace(engine, account, NEW)).rejects.toMatchObject({
      code: 'validation_failed',
    });

    expect(engine.providers.created).toHaveLength(providersBefore);
    expect(await engine.vault.get(account.id)).toEqual({
      kind: 'password',
      password: server.password,
    });
  });

  it('keeps the password update unchanged', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    server.password = 'rotated';
    const providersBefore = engine.providers.created.length;
    const verifiedBefore = engine.sender.verified.length;
    const rotated = { kind: 'password', password: 'rotated' };

    const updated = await engine.services.accounts.update(USER_ID, account.id, {
      password: 'rotated',
    });

    expect(engine.providers.created.slice(providersBefore)).toEqual([
      { accountId: account.id, credentials: rotated },
    ]);
    expect(engine.sender.verified.slice(verifiedBefore)).toEqual([
      { accountId: account.id, credentials: rotated },
    ]);
    expect(await engine.vault.get(account.id)).toEqual(rotated);
    expect(updated).toEqual({ ...account, status: updated.status });
    expect(await current(engine, account)).toEqual(updated);
  });
});
