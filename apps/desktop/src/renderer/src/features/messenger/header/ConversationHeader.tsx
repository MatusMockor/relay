import type { ChatConnection, ChatConversation } from '@relay/shared';
import { useUiStore } from '../../../state/ui-store';
import { ConversationName } from '../../sources/ConversationName';
import { WorkspaceTitle } from './WorkspaceTitle';

const useWorkspaceInTopBar = (): boolean =>
  useUiStore(
    (state) => state.openConversationId === null && state.folder.kind === 'chatConversation',
  );

export interface ConversationHeaderProps {
  readonly connection: ChatConnection;
  readonly conversation: ChatConversation;
}

export function ConversationHeader({ connection, conversation }: ConversationHeaderProps) {
  const inTopBar = useWorkspaceInTopBar();
  const { topic } = conversation;
  return (
    <header className="cm-head">
      <h2>
        <ConversationName conversation={conversation} size={14} />
      </h2>
      {topic === null || topic === '' ? null : (
        <p className="cm-topic" title={topic}>
          {topic}
        </p>
      )}
      {inTopBar ? null : <WorkspaceTitle connection={connection} />}
    </header>
  );
}
