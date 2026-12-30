import { chatConversationTitle, isChatChannel } from '@relay/client';
import type { ChatConversation } from '@relay/shared';
import { Icon } from '@relay/ui';
import { conversationIcon } from './conversation-icon';

export interface ConversationNameProps {
  readonly conversation: Pick<ChatConversation, 'kind' | 'name'>;
  readonly size?: number;
}

export function ConversationName({ conversation, size = 13 }: ConversationNameProps) {
  const channel = isChatChannel(conversation);
  return (
    <span className="conv-name">
      <Icon name={conversationIcon(conversation.kind)} size={size} />
      {channel ? <span className="sr-only">{chatConversationTitle(conversation)}</span> : null}
      <span className="conv-name-t" aria-hidden={channel || undefined}>
        {conversation.name}
      </span>
    </span>
  );
}
