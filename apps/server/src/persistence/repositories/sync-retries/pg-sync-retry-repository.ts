import {
  NotFoundError,
  type SyncRetry,
  type SyncRetryKind,
  type SyncRetryRepository,
} from '@relay/engine';
import type { MailboxId, UserId } from '@relay/shared/domain';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../database/database';
import { mailboxes, syncRetry } from '../../schema';
import { toSyncRetry, toSyncRetryInsert } from './sync-retry.mapper';

export class PgSyncRetryRepository implements SyncRetryRepository {
  constructor(private readonly db: DbExecutor) {}

  async list(mailboxId: MailboxId, uidValidity: number): Promise<SyncRetry[]> {
    const rows = await this.db
      .select()
      .from(syncRetry)
      .where(and(eq(syncRetry.mailboxId, mailboxId), eq(syncRetry.uidValidity, uidValidity)))
      .orderBy(asc(syncRetry.uid), asc(syncRetry.kind));
    return rows.map(toSyncRetry);
  }

  async record(retry: SyncRetry): Promise<void> {
    const values = toSyncRetryInsert(await this.mailboxOwner(retry), retry);
    await this.db
      .insert(syncRetry)
      .values(values)
      .onConflictDoUpdate({
        target: [syncRetry.mailboxId, syncRetry.kind, syncRetry.uid],
        set: {
          uidValidity: values.uidValidity,
          messageId: values.messageId,
          retries: values.retries,
          passes: values.passes,
          reason: values.reason,
          updatedAt: values.updatedAt,
        },
        setWhere: eq(syncRetry.accountId, retry.accountId),
      });
  }

  async countPass(mailboxId: MailboxId): Promise<void> {
    await this.db
      .update(syncRetry)
      .set({ passes: sql`${syncRetry.passes} + 1` })
      .where(eq(syncRetry.mailboxId, mailboxId));
  }

  async remove(mailboxId: MailboxId, kind: SyncRetryKind, uids: readonly number[]): Promise<void> {
    if (uids.length === 0) {
      return;
    }
    await this.db
      .delete(syncRetry)
      .where(
        and(
          eq(syncRetry.mailboxId, mailboxId),
          eq(syncRetry.kind, kind),
          inArray(syncRetry.uid, [...uids]),
        ),
      );
  }

  async clear(mailboxId: MailboxId): Promise<void> {
    await this.db.delete(syncRetry).where(eq(syncRetry.mailboxId, mailboxId));
  }

  private async mailboxOwner(retry: SyncRetry): Promise<UserId> {
    const [row] = await this.db
      .select({ userId: mailboxes.userId })
      .from(mailboxes)
      .where(and(eq(mailboxes.id, retry.mailboxId), eq(mailboxes.accountId, retry.accountId)));
    if (row === undefined) {
      throw new NotFoundError('Mailbox', retry.mailboxId);
    }
    return row.userId;
  }
}
