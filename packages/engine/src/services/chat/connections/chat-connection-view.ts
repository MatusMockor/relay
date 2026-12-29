import type { ChatConnection } from '@relay/shared/domain';
import type { ChatConnectionRecord } from '../../../model/chat';

export const toChatConnection = ({
  externalWorkspaceId: _externalWorkspaceId,
  createdAt: _createdAt,
  updatedAt: _updatedAt,
  ...connection
}: ChatConnectionRecord): ChatConnection => connection;

export const reachableView = (connection: ChatConnection, lost: boolean): ChatConnection =>
  lost && connection.status === 'ok' ? { ...connection, status: 'connecting' } : connection;
