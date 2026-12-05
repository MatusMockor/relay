import type { MailboxId } from '@relay/shared/domain';
import type { SyncRetry, SyncRetryKind, SyncRetryRepository } from '../../../src';
import type { MemoryDatabase } from './memory-database';

export const syncRetryKey = (mailboxId: MailboxId, kind: SyncRetryKind, uid: number): string =>
  `${mailboxId}:${kind}:${String(uid)}`;

export class MemorySyncRetries implements SyncRetryRepository {
  readonly calls: string[] = [];

  constructor(private readonly db: MemoryDatabase) {}

  list(mailboxId: MailboxId, uidValidity: number): Promise<SyncRetry[]> {
    this.calls.push('list');
    return Promise.resolve(
      [...this.db.tables.syncRetries.values()]
        .filter((retry) => retry.mailboxId === mailboxId && retry.uidValidity === uidValidity)
        .sort((left, right) => left.uid - right.uid || left.kind.localeCompare(right.kind)),
    );
  }

  record(retry: SyncRetry): Promise<void> {
    this.calls.push('record');
    this.db.tables.syncRetries.set(syncRetryKey(retry.mailboxId, retry.kind, retry.uid), retry);
    return Promise.resolve();
  }

  countPass(mailboxId: MailboxId): Promise<void> {
    this.calls.push('countPass');
    const { syncRetries } = this.db.tables;
    [...syncRetries.entries()]
      .filter(([, retry]) => retry.mailboxId === mailboxId)
      .forEach(([key, retry]) => syncRetries.set(key, { ...retry, passes: retry.passes + 1 }));
    return Promise.resolve();
  }

  remove(mailboxId: MailboxId, kind: SyncRetryKind, uids: readonly number[]): Promise<void> {
    this.calls.push('remove');
    uids.forEach((uid) => this.db.tables.syncRetries.delete(syncRetryKey(mailboxId, kind, uid)));
    return Promise.resolve();
  }

  clear(mailboxId: MailboxId): Promise<void> {
    this.calls.push('clear');
    const { syncRetries } = this.db.tables;
    [...syncRetries.entries()]
      .filter(([, retry]) => retry.mailboxId === mailboxId)
      .forEach(([key]) => syncRetries.delete(key));
    return Promise.resolve();
  }
}
