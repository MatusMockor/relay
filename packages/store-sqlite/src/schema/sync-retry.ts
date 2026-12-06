import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { mailboxes } from './mailboxes';

export const syncRetry = sqliteTable(
  'sync_retry',
  {
    mailboxId: text('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    uid: integer('uid').notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    uidValidity: integer('uid_validity').notNull(),
    messageId: text('message_id'),
    retries: integer('retries').notNull(),
    passes: integer('passes').notNull(),
    reason: text('reason').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.mailboxId, table.kind, table.uid] })],
);

export type SyncRetryRow = typeof syncRetry.$inferSelect;
