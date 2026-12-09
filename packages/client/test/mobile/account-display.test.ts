import { createDemoMailClient } from '@relay/client/demo';
import { accountLabel } from '@relay/client/mobile';
import type { MailAccount } from '@relay/shared';
import { describe, expect, it } from 'vitest';

describe('account label', () => {
  it('distinguishes accounts that share a name by email', async () => {
    const [first, second, ...rest] = await createDemoMailClient().listAccounts();
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    const displayName = first?.displayName ?? '';
    const renamed = { ...(second as MailAccount), displayName };
    const accounts = [first as MailAccount, renamed, ...rest];

    [first as MailAccount, renamed].forEach((account) => {
      expect(accountLabel(account, accounts)).toBe(`${displayName} (${account.email})`);
    });
  });
});
