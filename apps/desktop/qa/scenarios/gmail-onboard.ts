import { type AppGeneration, currentApp } from '../app/app-generation';
import { fillImapAccount, submitAccountForm } from '../app/imap-account';
import { gmailAccountInput } from '../gmail/gmail-account-input';
import type { GmailScenarioContext } from './gmail-scenario';

export const fillGmailAccount = async (
  context: GmailScenarioContext,
  app: AppGeneration = currentApp,
): Promise<void> => {
  await app.openAccountForm(context.page);
  await fillImapAccount(context.page, gmailAccountInput(context.gmail));
};

export const submitGmailAccount = async (
  context: GmailScenarioContext,
  submitted: number,
  app: AppGeneration = currentApp,
): Promise<void> => {
  await submitAccountForm(context.page);
  context.step(`Gmail account added through the IMAP form in ${String(Date.now() - submitted)} ms`);
  await app.showInbox(context.page);
};

export const addGmailAccount = async (
  context: GmailScenarioContext,
  app: AppGeneration = currentApp,
): Promise<void> => {
  await fillGmailAccount(context, app);
  await submitGmailAccount(context, Date.now(), app);
};
