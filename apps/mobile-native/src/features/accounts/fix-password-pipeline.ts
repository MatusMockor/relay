import type { MailClient } from '@relay/client';
import { classifyConnectionError, classifyConnectionTest } from '@relay/client/accounts';
import type { MailAccount } from '@relay/shared';

const SAVE_FAILED = 'Heslo sa nepodarilo uložiť. Skús to znova.';

const verifyAndSave = async (
  client: MailClient,
  account: MailAccount,
  password: string,
): Promise<readonly string[]> => {
  const { settings } = account;
  const checked = await client.testConnection({ settings, password });
  const problems = classifyConnectionTest(checked, settings);
  if (problems.length > 0) {
    return problems.map((problem) => problem.message);
  }
  await client.updateAccount(account.id, { password });
  void client.syncNow(account.id).catch(() => undefined);
  return [];
};

export const fixPasswordProblems = (
  client: MailClient,
  account: MailAccount,
  password: string,
): Promise<readonly string[]> =>
  verifyAndSave(client, account, password).catch((failure: unknown) => {
    const problems = classifyConnectionError(failure, account.settings);
    return problems.length > 0 ? problems.map((problem) => problem.message) : [SAVE_FAILED];
  });
