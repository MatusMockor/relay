import { z } from 'zod';
import { AccountIdSchema } from './ids';
import { MailboxRoleSchema } from './mailbox';

export const MAX_REFRESH_ACCOUNTS = 100;

export const RefreshableRoleSchema = MailboxRoleSchema.extract([
  'inbox',
  'sent',
  'drafts',
  'trash',
  'archive',
  'spam',
]);
export type RefreshableRole = z.infer<typeof RefreshableRoleSchema>;

export const FolderRefreshRequestSchema = z.object({
  accountIds: z.array(AccountIdSchema).max(MAX_REFRESH_ACCOUNTS).optional(),
  role: RefreshableRoleSchema,
});
export type FolderRefreshRequest = z.infer<typeof FolderRefreshRequestSchema>;
