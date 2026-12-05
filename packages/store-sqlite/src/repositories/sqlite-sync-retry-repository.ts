import type { SyncRetry, SyncRetryKind, SyncRetryRepository } from '@relay/engine';
import type { MailboxId } from '@relay/shared/domain';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { SqliteExecutor } from '../executor/sqlite-executor';
import { toSyncRetry } from '../mappers/sync-retry-mapper';
import { syncRetry } from '../schema';

export class SqliteSyncRetryRepository implements SyncRetryRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  list(mailboxId: MailboxId, uidValidity: number): Promise<SyncRetry[]> {
    return this.executor.execute((db) =>
      db
        .select()
        .from(syncRetry)
        .where(and(eq(syncRetry.mailboxId, mailboxId), eq(syncRetry.uidValidity, uidValidity)))
        .orderBy(asc(syncRetry.uid), asc(syncRetry.kind))
        .all()
        .map(toSyncRetry),
    );
  }

  record(retry: SyncRetry): Promise<void> {
    return this.executor.execute((db) => {
      const values = {
        accountId: retry.accountId,
        uidValidity: retry.uidValidity,
        messageId: retry.messageId,
        retries: retry.retries,
        passes: retry.passes,
        reason: retry.reason,
        updatedAt: retry.updatedAt,
      };
      db.insert(syncRetry)
        .values({ mailboxId: retry.mailboxId, kind: retry.kind, uid: retry.uid, ...values })
        .onConflictDoUpdate({
          target: [syncRetry.mailboxId, syncRetry.kind, syncRetry.uid],
          set: values,
        })
        .run();
    });
  }

  countPass(mailboxId: MailboxId): Promise<void> {
    return this.executor.execute((db) => {
      db.update(syncRetry)
        .set({ passes: sql`${syncRetry.passes} + 1` })
        .where(eq(syncRetry.mailboxId, mailboxId))
        .run();
    });
  }

  remove(mailboxId: MailboxId, kind: SyncRetryKind, uids: readonly number[]): Promise<void> {
    if (uids.length === 0) {
      return Promise.resolve();
    }
    return this.executor.execute((db) => {
      db.delete(syncRetry)
        .where(
          and(
            eq(syncRetry.mailboxId, mailboxId),
            eq(syncRetry.kind, kind),
            inArray(syncRetry.uid, [...uids]),
          ),
        )
        .run();
    });
  }

  clear(mailboxId: MailboxId): Promise<void> {
    return this.executor.execute((db) => {
      db.delete(syncRetry).where(eq(syncRetry.mailboxId, mailboxId)).run();
    });
  }
}
