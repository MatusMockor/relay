import type { SyncRetry, SyncRetryKind } from '@relay/engine';
import { AccountIdSchema, MailboxIdSchema, MessageIdSchema } from '@relay/shared/domain';
import { z } from 'zod';
import type { SyncRetryRow } from '../schema';

const SyncRetryKindSchema = z.enum(['message', 'calendar']) satisfies z.ZodType<SyncRetryKind>;

export const toSyncRetry = (row: SyncRetryRow): SyncRetry => ({
  accountId: AccountIdSchema.parse(row.accountId),
  mailboxId: MailboxIdSchema.parse(row.mailboxId),
  kind: SyncRetryKindSchema.parse(row.kind),
  uidValidity: row.uidValidity,
  uid: row.uid,
  messageId: MessageIdSchema.nullable().parse(row.messageId),
  retries: row.retries,
  passes: row.passes,
  reason: row.reason,
  updatedAt: row.updatedAt,
});
