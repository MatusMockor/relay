import type { ChatConnectionRecord } from '@relay/engine';
import { ChatConnectionSchema, ChatExternalIdSchema } from '@relay/shared/domain';
import type { ChatConnectionInsert, ChatConnectionRow } from '../schema';

export const toChatConnectionRecord = (row: ChatConnectionRow): ChatConnectionRecord => ({
  ...ChatConnectionSchema.parse(row),
  externalWorkspaceId: ChatExternalIdSchema.parse(row.externalWorkspaceId),
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const toChatConnectionRow = (record: ChatConnectionRecord): ChatConnectionInsert => ({
  id: record.id,
  provider: record.provider,
  externalWorkspaceId: record.externalWorkspaceId,
  workspaceName: record.workspaceName,
  workspaceUrl: record.workspaceUrl,
  workspaceIconUrl: record.workspaceIconUrl,
  selfMemberId: record.selfMemberId,
  selfName: record.selfName,
  status: record.status,
  lastError: record.lastError,
  canWrite: record.canWrite,
  agentAccess: record.agentAccess,
  showAll: record.showAll,
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
});
