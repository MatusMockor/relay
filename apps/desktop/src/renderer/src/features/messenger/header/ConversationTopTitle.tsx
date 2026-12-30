import { useChatConversationEntry } from '@relay/client/react';
import type { ChatConversationId } from '@relay/shared';
import { WorkspaceTitle } from './WorkspaceTitle';

export function ConversationTopTitle({
  conversationId,
}: {
  readonly conversationId: ChatConversationId;
}) {
  const entry = useChatConversationEntry(conversationId);
  return entry === null ? (
    <span className="cm-ws-n">Slack</span>
  ) : (
    <WorkspaceTitle connection={entry.connection} />
  );
}
