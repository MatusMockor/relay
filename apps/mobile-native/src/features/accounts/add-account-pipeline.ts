import { type MailClient, MailClientError } from '@relay/client';
import {
  type AccountFormValues,
  classifyConnectionError,
  classifyConnectionTest,
  optionalText,
} from '@relay/client/accounts';
import type { ImapSmtpSettings } from '@relay/shared';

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
): Promise<readonly string[]> => {
  const { password } = values;
  const checked = await client.testConnection({ settings, password });
  const problems = classifyConnectionTest(checked, settings);
  if (problems.length > 0) {
    return problems.map((problem) => problem.message);
  }
  await client.createAccount({
    provider: 'imap',
    email: values.email.trim(),
    password,
    settings,
    senderName: optionalText(values.senderName),
  });
  return [];
};

export const addAccountProblems = (
  client: MailClient,
  values: AccountFormValues,
  settings: ImapSmtpSettings,
): Promise<readonly string[]> =>
  connectAndCreate(client, values, settings).catch((failure: unknown) =>
    failureMessages(failure, settings),
  );
