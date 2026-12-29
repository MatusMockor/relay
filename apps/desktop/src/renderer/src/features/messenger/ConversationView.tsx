import { chatConversationTitle } from '@relay/client';
import { useChatConversationEntry } from '@relay/client/react';
import type { ChatConversationId } from '@relay/shared';
import { SourcePlaceholder } from '../sources/SourcePlaceholder';

export interface ConversationViewProps {
  readonly conversationId: ChatConversationId;
}

export function ConversationView({ conversationId }: ConversationViewProps) {
  const entry = useChatConversationEntry(conversationId);
  return (
    <SourcePlaceholder
      icon="bubble"
      title={entry === null ? 'Konverzácia' : chatConversationTitle(entry.conversation)}
      text="Správy z tejto konverzácie sa zobrazia tu."
    />
  );
}
