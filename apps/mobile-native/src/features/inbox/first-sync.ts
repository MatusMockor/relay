import type { MailView } from '@relay/client/mobile';
import type { AccountStatus, MailAccount } from '@relay/shared';

const HEALTHY: ReadonlySet<AccountStatus> = new Set(['connected', 'syncing']);

const isFirstSyncing = (account: MailAccount): boolean =>
  account.lastSyncedAt === null && HEALTHY.has(account.status);

export const awaitsFirstSync = (view: MailView, accounts: readonly MailAccount[]): boolean =>
  view === 'inbox' && accounts.some(isFirstSyncing);
