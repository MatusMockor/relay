import type { MailboxId } from '@relay/shared/domain';
import type { SyncRetry, SyncRetryKind } from '../model/sync-retry';

export interface SyncRetryRepository {
  list(mailboxId: MailboxId, uidValidity: number): Promise<SyncRetry[]>;
  record(retry: SyncRetry): Promise<void>;
  countPass(mailboxId: MailboxId): Promise<void>;
  remove(mailboxId: MailboxId, kind: SyncRetryKind, uids: readonly number[]): Promise<void>;
  clear(mailboxId: MailboxId): Promise<void>;
}
