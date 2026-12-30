import { type AppGeneration, currentApp } from '../app/app-generation';
import { addImapAccount, imapAccountOf } from '../app/imap-account';
import { waitForInbox } from '../app/inbox';
import type { ScenarioContext } from './scenario-context';

export const onboardGreenMail = async (
  { page, step, user }: Pick<ScenarioContext, 'page' | 'step' | 'user'>,
  minRows = 1,
  app: AppGeneration = currentApp,
): Promise<number> => {
  step('local mode');
  await app.openAccountForm(page);
  step(`adding IMAP account ${user.email}`);
  await addImapAccount(page, imapAccountOf(user));
  await app.showInbox(page);
  const rows = await waitForInbox(page, minRows);
  step(`inbox shows ${String(rows)} rows`);
  return rows;
};
