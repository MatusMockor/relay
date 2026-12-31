import type { ChatConnection } from '@relay/shared/domain';
import type { ChatConnectionRecord } from '../../../model/chat';

export const toChatConnection = ({
  externalWorkspaceId: _externalWorkspaceId,
  createdAt: _createdAt,
  updatedAt: _updatedAt,
  ...connection
}: ChatConnectionRecord): ChatConnection => connection;

export interface ChatReach {
  readonly lost: boolean;
  readonly liveLost: boolean;
  readonly liveSilent: boolean;
}

export const reachableView = (
  connection: ChatConnection,
  { lost, liveLost, liveSilent }: ChatReach,
): ChatConnection => {
  if (connection.status !== 'ok') {
    return connection;
  }
  if (lost) {
    return { ...connection, status: 'connecting' };
  }
  if (liveLost) {
    return { ...connection, liveInterrupted: true };
  }
  return liveSilent ? { ...connection, liveSilent: true } : connection;
};
