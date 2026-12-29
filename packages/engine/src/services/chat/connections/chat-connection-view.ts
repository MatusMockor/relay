import type { ChatConnection } from '@relay/shared/domain';
import type { ChatConnectionRecord } from '../../../model/chat';

export const toChatConnection = ({
  externalWorkspaceId: _externalWorkspaceId,
  createdAt: _createdAt,
  updatedAt: _updatedAt,
  ...connection
}: ChatConnectionRecord): ChatConnection => connection;
