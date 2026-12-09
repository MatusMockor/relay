import type { MailAccount, OAuthCredentials } from '@relay/shared/domain';
import { expect } from 'vitest';
import { seedAccount } from './fixtures';
import { MemoryAccountRepository } from './memory/memory-account-repository';
import { type TestEngine, USER_ID } from './test-engine';

export const REPLACED_EMAIL = 'jana@gmail.com';

export const oauthCredentials = (
  name: string,
  overrides: Partial<OAuthCredentials> = {},
): OAuthCredentials => ({
  kind: 'oauth',
  provider: 'gmail',
  accessToken: `access-${name}`,
  refreshToken: `refresh-${name}`,
  expiresAt: '2026-11-15T11:00:00.000Z',
  scope: 'https://mail.google.com/ openid email',
  subject: 'google-sub-1',
  ...overrides,
});

export const OLD_CREDENTIALS = oauthCredentials('old');
export const NEW_CREDENTIALS = oauthCredentials('new');

export const seedGmailWithCredentials = async (
  engine: TestEngine,
  stored: OAuthCredentials = OLD_CREDENTIALS,
) => {
  const seeded = await seedAccount(engine, { provider: 'gmail', email: REPLACED_EMAIL });
  await engine.vault.set(seeded.account.id, stored);
  return seeded;
};

export const replaceCredentials = (
  engine: TestEngine,
  account: MailAccount,
  replacement: OAuthCredentials,
) => engine.services.accounts.update(USER_ID, account.id, {}, { credentials: replacement });

export const memoryAccountsOf = (engine: TestEngine): MemoryAccountRepository => {
  const accounts = engine.repositories.accounts;
  expect(accounts).toBeInstanceOf(MemoryAccountRepository);
  return accounts as MemoryAccountRepository;
};
