import type { AccountId, MailboxId, MessageId, UserId } from '@relay/shared/domain';
import { bigint, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { mailAccounts } from './accounts';
import { timestampTz } from './columns';
import { mailboxes } from './mailboxes';
import { users } from './users';

export const syncRetry = pgTable(
  'sync_retry',
  {
    mailboxId: text('mailbox_id')
      .$type<MailboxId>()
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    uid: bigint('uid', { mode: 'number' }).notNull(),
    userId: text('user_id')
      .$type<UserId>()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id')
      .$type<AccountId>()
      .notNull()
      .references(() => mailAccounts.id, { onDelete: 'cascade' }),
    uidValidity: bigint('uid_validity', { mode: 'number' }).notNull(),
    messageId: text('message_id').$type<MessageId>(),
    retries: integer('retries').notNull(),
    passes: integer('passes').notNull(),
    reason: text('reason').notNull(),
    updatedAt: timestampTz('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.mailboxId, table.kind, table.uid] })],
);
