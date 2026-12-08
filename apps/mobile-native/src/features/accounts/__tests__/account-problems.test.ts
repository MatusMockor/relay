import { buildDemoState, demoIds } from '@relay/client/demo';
import { type MailAccount, MailAccountSchema } from '@relay/shared';
import { accountProblemsOf, failureKindOf, isOffline } from '../account-problems';

const accounts = buildDemoState(new Date()).accounts;

const accountOf = (key: string): MailAccount =>
  MailAccountSchema.parse(accounts.find((candidate) => candidate.id === demoIds.account(key)));

const gmail = accountOf('os');
const imap = accountOf('efa');

const failing = (account: MailAccount, detail: string): MailAccount => ({
  ...account,
  status: 'error',
  lastError: `Could not connect to ${account.email}: ${detail}`,
});

const tokenFailure = (reason: string): string => `Google token request failed: ${reason}`;

describe('account problems', () => {
  it('treats a rejected Google token as a login problem', () => {
    const account = failing(gmail, tokenFailure('invalid_grant'));

    expect(failureKindOf(account)).toBe('login');
    expect(accountProblemsOf([account, imap])).toEqual([{ account, kind: 'login' }]);
  });

  it('treats a rejected Gmail login as a login problem', () => {
    const account = failing(gmail, 'IMAP: AUTHENTICATIONFAILED Invalid credentials');

    expect(failureKindOf(account)).toBe('login');
    expect(accountProblemsOf([account])).toEqual([{ account, kind: 'login' }]);
  });

  it('treats a Google client problem as configuration', () => {
    const invalid = failing(gmail, tokenFailure('invalid_client'));
    const unauthorized = { ...invalid, lastError: tokenFailure('unauthorized_client') };

    expect([invalid, unauthorized].map(failureKindOf)).toEqual(['configuration', 'configuration']);
    expect(accountProblemsOf([invalid, imap])).toEqual([
      { account: invalid, kind: 'configuration' },
    ]);
    expect(isOffline([invalid])).toBe(false);
  });

  it('treats an unreachable Google token endpoint as offline', () => {
    const unreachable = ['ENETUNREACH', 'ETIMEDOUT', 'redirect'].map((reason) =>
      failing(gmail, tokenFailure(reason)),
    );

    expect(unreachable.map(failureKindOf)).toEqual(['unreachable', 'unreachable', 'unreachable']);
    unreachable.forEach((account) => {
      expect(isOffline([account])).toBe(true);
      expect(accountProblemsOf([account])).toEqual([]);
      expect(accountProblemsOf([account, imap])).toEqual([{ account, kind: 'sync' }]);
    });
  });
});
