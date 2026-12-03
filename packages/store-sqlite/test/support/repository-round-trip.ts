import type { Page, Repositories } from '@relay/engine';
import {
  DEFAULT_USER_SETTINGS,
  type MailAccount,
  type Message,
  type Task,
  TaskIdSchema,
  type ThreadSummary,
  type UserSettings,
} from '@relay/shared/domain';
import { LOCAL_USER_ID } from '../../src';
import { buildMessage, buildThread, messageId, NO_HEADERS } from './fixtures';
import { folderQuery } from './folder-scenario';
import { seedAccount } from './seed';
import type { ScopeStore } from './unit-of-work-scope-cases';

export interface RoundTrip {
  readonly updatedAccount: MailAccount | null;
  readonly reorderedAccounts: number;
  readonly accounts: MailAccount[];
  readonly thread: ThreadSummary | null;
  readonly inbox: Page<ThreadSummary>;
  readonly search: Page<ThreadSummary>;
  readonly messages: Message[];
  readonly tasks: Page<Task>;
  readonly settings: UserSettings | null;
  readonly settingsReplaced: boolean;
  readonly staleSettingsReplaced: boolean;
}

const TASK_ID = TaskIdSchema.parse('task-1');

const buildTask = (thread: ThreadSummary): Task => ({
  id: TASK_ID,
  userId: LOCAL_USER_ID,
  threadId: thread.id,
  jiraKey: null,
  title: 'Zaplatiť faktúru',
  aiWhat: null,
  state: 'open',
  source: 'manual',
  priority: 'none',
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
});

const seedThread = async (repositories: Repositories): Promise<ThreadSummary> => {
  const { account, inbox } = await seedAccount(repositories);
  const thread = await repositories.threads.upsert(
    buildThread({ accountId: account.id, messageCount: 2 }),
  );
  await repositories.messages.upsert(buildMessage({ mailboxId: inbox.id }), NO_HEADERS);
  await repositories.messages.upsert(
    buildMessage({
      id: messageId('msg-2'),
      mailboxId: inbox.id,
      uid: 2,
      messageIdHeader: '<msg-2@klient.sk>',
      inReplyTo: '<msg-1@klient.sk>',
      date: '2026-11-11T09:30:00.000Z',
      textBody: 'Pripomínam úhradu.',
    }),
    NO_HEADERS,
  );
  await repositories.messages.updateFlags(messageId('msg-1'), {
    seen: true,
    flagged: true,
    answered: false,
  });
  return thread;
};

const saveSettings = async (repositories: Repositories): Promise<readonly boolean[]> => {
  const compact: UserSettings = { ...DEFAULT_USER_SETTINGS, density: 'compact' };
  await repositories.settings.save(LOCAL_USER_ID, DEFAULT_USER_SETTINGS);
  const replaced = await repositories.settings.saveIfUnchanged(
    LOCAL_USER_ID,
    DEFAULT_USER_SETTINGS,
    compact,
  );
  const stale = await repositories.settings.saveIfUnchanged(LOCAL_USER_ID, DEFAULT_USER_SETTINGS, {
    ...DEFAULT_USER_SETTINGS,
    notifications: 'digest',
  });
  return [replaced, stale];
};

export const repositoryRoundTrip = async ({ repositories }: ScopeStore): Promise<RoundTrip> => {
  const thread = await seedThread(repositories);
  const updatedAccount = await repositories.accounts.update(LOCAL_USER_ID, thread.accountId, {
    syncIntervalSeconds: 60,
  });
  const reorderedAccounts = await repositories.accounts.reorder(LOCAL_USER_ID, [thread.accountId]);
  await repositories.tasks.upsert(buildTask(thread));
  await repositories.tasks.update(LOCAL_USER_ID, TASK_ID, {
    priority: 'urgent',
    updatedAt: '2026-11-12T10:00:00.000Z',
  });
  const [settingsReplaced = false, staleSettingsReplaced = true] = await saveSettings(repositories);
  return {
    updatedAccount,
    reorderedAccounts,
    accounts: await repositories.accounts.listByUser(LOCAL_USER_ID),
    thread: await repositories.threads.findById(LOCAL_USER_ID, thread.id),
    inbox: await repositories.threads.queryFolder(LOCAL_USER_ID, folderQuery()),
    search: await repositories.threads.queryFolder(
      LOCAL_USER_ID,
      folderQuery({ search: 'uhradu' }),
    ),
    messages: await repositories.messages.listByThread(LOCAL_USER_ID, thread.id),
    tasks: await repositories.tasks.list(LOCAL_USER_ID, { state: null, cursor: null, limit: 10 }),
    settings: await repositories.settings.find(LOCAL_USER_ID),
    settingsReplaced,
    staleSettingsReplaced,
  };
};
