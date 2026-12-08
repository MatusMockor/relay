import type { GreenMailAccount } from '@relay/local-runtime/testing';
import type { MailAccount } from '@relay/shared';
import {
  addSyncedAccount,
  type AppSession,
  type Cleanups,
  type CoreSetup,
  startAppSession,
  tempDatabaseFile,
} from './accounts-world';
import { createGreenMailMailbox } from './greenmail-mailbox';
import { type NodeJournalFolder, tempJournalFolder } from './node-journal-folder';
import { appendMail } from './raw-mail';
import { RefusingSecretStore } from './refusing-secret-store';

export const A_NAME = 'Anna';
export const B_NAME = 'Boris';
export const A_SUBJECT = 'Kalamár od Anny';
export const B_SUBJECT = 'Kalamár od Borisa';
export const B_OLD_SUBJECT = 'Objednávka kalamár na sklad';
export const A_OLD_SUBJECT = 'Starý kalamár Anny';
export const SEARCH_TEXT = 'kalamár';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface TwoAccounts {
  readonly session: AppSession;
  readonly secrets: RefusingSecretStore;
  readonly file: string;
  readonly first: MailAccount;
  readonly second: MailAccount | null;
  readonly firstMailbox: GreenMailAccount;
  readonly secondMailbox: GreenMailAccount;
  readonly folder: NodeJournalFolder;
}

export interface TwoAccountsSetup extends CoreSetup {
  readonly secondAdded?: boolean;
  readonly oldMail?: 'second' | 'both';
}

const mailboxOf = async (cleanups: Cleanups): Promise<GreenMailAccount> => {
  const mailbox = await createGreenMailMailbox();
  cleanups.push(() => mailbox.remove());
  return mailbox;
};

const ago = (ms: number): Date => new Date(Date.now() - ms);

export const startTwoAccounts = async (
  cleanups: Cleanups,
  setup: TwoAccountsSetup = {},
): Promise<TwoAccounts> => {
  const firstMailbox = await mailboxOf(cleanups);
  const secondMailbox = await mailboxOf(cleanups);
  await appendMail(secondMailbox, {
    subject: B_SUBJECT,
    text: 'Boris píše.',
    date: ago(2 * HOUR_MS),
  });
  const old = ago(400 * DAY_MS);
  if (setup.oldMail !== undefined) {
    await appendMail(secondMailbox, { subject: B_OLD_SUBJECT, text: 'Tri fľaše.', date: old });
  }
  if (setup.oldMail === 'both') {
    await appendMail(firstMailbox, { subject: A_OLD_SUBJECT, text: 'Jedna fľaša.', date: old });
  }
  await appendMail(firstMailbox, { subject: A_SUBJECT, text: 'Anna píše.', date: ago(HOUR_MS) });
  const secrets = new RefusingSecretStore();
  const file = tempDatabaseFile(cleanups);
  const journal = tempJournalFolder();
  cleanups.push(journal.cleanup);
  const { folder } = journal;
  const session = await startAppSession(cleanups, file, secrets, { ...setup, folder });
  const first = await addSyncedAccount(session.core, firstMailbox, A_NAME, [A_SUBJECT]);
  const second =
    setup.secondAdded === false
      ? null
      : await addSyncedAccount(session.core, secondMailbox, B_NAME, [B_SUBJECT]);
  return { session, secrets, file, first, second, firstMailbox, secondMailbox, folder };
};

export const runCleanups = async (cleanups: Cleanups): Promise<void> => {
  const failures: string[] = [];
  for (const cleanup of cleanups.splice(0).reverse()) {
    const [result] = await Promise.allSettled([Promise.resolve().then(cleanup)]);
    if (result.status === 'rejected') {
      failures.push(String(result.reason));
    }
  }
  expect(failures).toEqual([]);
};

export const restartSession = (cleanups: Cleanups, world: TwoAccounts): Promise<AppSession> =>
  startAppSession(cleanups, world.file, world.secrets, { folder: world.folder });

export interface StoredAccounts {
  readonly accountIds: readonly string[];
  readonly secrets: readonly (readonly [string, string | null])[];
}

export const storedAccounts = async (world: TwoAccounts): Promise<StoredAccounts> => {
  const accounts = await world.session.core.listAccounts();
  const keys = [...world.secrets.keys()].sort();
  const secrets = await Promise.all(
    keys.map(async (key) => [key, await world.secrets.get(key)] as const),
  );
  return { accountIds: accounts.map(({ id }) => id), secrets };
};
