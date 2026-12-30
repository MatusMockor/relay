import type { ChatConnectionRecord, ChatMessageRecord } from '@relay/engine';
import { createSqliteChatRepositories, type NodeSqliteDatabase } from '../../src';
import { buildConnection, buildEntry } from './chat-fixtures';

type LegacyRow = Readonly<Record<string, string | number | null>>;

const insertRow = (database: NodeSqliteDatabase, table: string, row: LegacyRow): void => {
  const columns = Object.keys(row);
  const values = columns.map((column) => `@${column}`);
  database.sqlite
    .prepare(`insert into ${table} (${columns.join(', ')}) values (${values.join(', ')})`)
    .run(row);
};

const insertLegacyChatConnection = (
  database: NodeSqliteDatabase,
  connection: ChatConnectionRecord,
): void => {
  insertRow(database, 'chat_connections', {
    id: connection.id,
    provider: connection.provider,
    external_workspace_id: connection.externalWorkspaceId,
    workspace_name: connection.workspaceName,
    workspace_url: connection.workspaceUrl,
    workspace_icon_url: connection.workspaceIconUrl,
    self_member_id: connection.selfMemberId,
    self_name: connection.selfName,
    status: connection.status,
    last_error: connection.lastError,
    can_write: Number(connection.canWrite),
    agent_access: Number(connection.agentAccess),
    show_all: Number(connection.showAll),
    created_at: connection.createdAt,
    updated_at: connection.updatedAt,
  });
};

export const seedLegacyChat = async (database: NodeSqliteDatabase): Promise<void> => {
  insertLegacyChatConnection(database, buildConnection());
  await createSqliteChatRepositories(database).conversations.upsert(buildEntry());
};

export const insertLegacyChatMessage = (
  database: NodeSqliteDatabase,
  message: ChatMessageRecord,
): void => {
  insertRow(database, 'chat_messages', {
    id: message.id,
    conversation_id: message.conversationId,
    ts: message.ts,
    thread_ts: message.threadTs,
    root_ts: message.threadTs ?? message.ts,
    in_channel: Number(message.threadTs === null || message.alsoInChannel),
    author_id: message.authorId,
    author_name: message.authorName,
    author_avatar_url: message.authorAvatarUrl,
    sent_at: message.sentAt,
    sent_at_ts: Date.parse(message.sentAt),
    edited_at: message.editedAt,
    text: message.text,
    blocks: JSON.stringify(message.blocks),
    reactions: JSON.stringify(message.reactions),
    files: JSON.stringify(message.files),
    reply_count: message.replyCount,
    latest_reply_at: message.latestReplyAt,
    is_own: Number(message.isOwn),
    is_system: Number(message.isSystem),
    also_in_channel: Number(message.alsoInChannel),
    mentions_self: Number(message.mentionsSelf),
  });
};
