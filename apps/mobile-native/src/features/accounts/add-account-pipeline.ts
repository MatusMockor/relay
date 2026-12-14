import { type MailClient, MailClientError } from '@relay/client';
import {
  type AccountFormValues,
  classifyConnectionError,
  classifyConnectionTest,
  optionalText,
} from '@relay/client/accounts';
import type { AccountId, ImapSmtpSettings } from '@relay/shared';

export type AddAccountOutcome =
  | { readonly added: AccountId }
  | { readonly problems: readonly string[] };

const DUPLICATE_ACCOUNT = 'Tento účet už máš pridaný.';
export const ADD_FAILED = 'Účet sa nepodarilo pridať. Skús to znova.';

const failureMessages = (failure: unknown, settings: ImapSmtpSettings): readonly string[] => {
  const problems = classifyConnectionError(failure, settings);
  if (problems.length > 0) {
    return problems.map((problem) => problem.message);
  }
  if (failure instanceof MailClientError && failure.code === 'conflict') {
    return [DUPLICATE_ACCOUNT];
  }
  return [ADD_FAILED];
};

const connectAndCreate = async (
  client: MailClient,
  values: AccountFormValues,
  settings: ImapSmtpSettings,
): Promise<AddAccountOutcome> => {
  const { password } = values;
  const checked = await client.testConnection({ settings, password });
  const problems = classifyConnectionTest(checked, settings);
  if (problems.length > 0) {
    return { problems: problems.map((problem) => problem.message) };
  }
  const account = await client.createAccount({
    provider: 'imap',
    email: values.email.trim(),
    password,
    settings,
    senderName: optionalText(values.senderName),
  });
  return { added: account.id };
};

export const addImapAccount = (
  client: MailClient,
  values: AccountFormValues,
  settings: ImapSmtpSettings,
): Promise<AddAccountOutcome> =>
  connectAndCreate(client, values, settings).catch((failure: unknown) => ({
    problems: failureMessages(failure, settings),
  }));
