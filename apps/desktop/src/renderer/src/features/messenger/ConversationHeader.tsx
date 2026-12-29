import { chatConversationTitle } from '@relay/client';
import type { ChatConversation } from '@relay/shared';
import { useUiStore } from '../../state/ui-store';

const useTitleInTopBar = (): boolean =>
  useUiStore(
    (state) => state.openConversationId === null && state.folder.kind === 'chatConversation',
  );

export function ConversationHeader({ conversation }: { readonly conversation: ChatConversation }) {
  const titled = useTitleInTopBar();
  const topic = conversation.topic === '' ? null : conversation.topic;
  if (titled && topic === null) {
    return null;
  }
  return (
    <header className="cm-head">
      {titled ? null : <h2>{chatConversationTitle(conversation)}</h2>}
      {topic === null ? null : (
        <p className="cm-topic" title={topic}>
          {topic}
        </p>
      )}
    </header>
  );
}
