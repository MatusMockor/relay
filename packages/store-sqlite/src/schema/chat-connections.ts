import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const chatConnections = sqliteTable('chat_connections', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull(),
  externalWorkspaceId: text('external_workspace_id').notNull(),
  workspaceName: text('workspace_name').notNull(),
  workspaceUrl: text('workspace_url').notNull(),
  workspaceIconUrl: text('workspace_icon_url'),
  selfMemberId: text('self_member_id').notNull(),
  selfName: text('self_name').notNull(),
  status: text('status').notNull(),
  lastError: text('last_error'),
  canWrite: integer('can_write', { mode: 'boolean' }).notNull(),
  agentAccess: integer('agent_access', { mode: 'boolean' }).notNull().default(false),
  showAll: integer('show_all', { mode: 'boolean' }).notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  repliesSince: text('replies_since'),
});

export type ChatConnectionRow = typeof chatConnections.$inferSelect;
export type ChatConnectionInsert = Omit<ChatConnectionRow, 'repliesSince'>;
