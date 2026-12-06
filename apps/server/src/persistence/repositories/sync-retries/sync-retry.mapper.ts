import type { SyncRetry, SyncRetryKind } from '@relay/engine';
import type { UserId } from '@relay/shared/domain';
import { z } from 'zod';
import type { syncRetry } from '../../schema';
import { toDate, toIso } from '../../support/timestamps';

type SyncRetryRow = typeof syncRetry.$inferSelect;
type SyncRetryInsert = typeof syncRetry.$inferInsert;

const SyncRetryKindSchema = z.enum(['message', 'calendar']) satisfies z.ZodType<SyncRetryKind>;

export const toSyncRetry = (row: SyncRetryRow): SyncRetry => ({
  accountId: row.accountId,
  mailboxId: row.mailboxId,
  kind: SyncRetryKindSchema.parse(row.kind),
  uidValidity: row.uidValidity,
  uid: row.uid,
  messageId: row.messageId,
  retries: row.retries,
  passes: row.passes,
  reason: row.reason,
  updatedAt: toIso(row.updatedAt),
});

export const toSyncRetryInsert = (userId: UserId, retry: SyncRetry): SyncRetryInsert => ({
  mailboxId: retry.mailboxId,
  kind: retry.kind,
  uid: retry.uid,
  userId,
  accountId: retry.accountId,
  uidValidity: retry.uidValidity,
  messageId: retry.messageId,
  retries: retry.retries,
  passes: retry.passes,
  reason: retry.reason,
  updatedAt: toDate(retry.updatedAt),
});
