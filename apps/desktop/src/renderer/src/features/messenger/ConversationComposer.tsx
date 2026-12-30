import { chatConversationTitle, chatConversationUrl, isChatChannel } from '@relay/client';
import { useSendChatMessage } from '@relay/client/react';
import type { ChatConversation, ChatTs } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { MessageComposer } from './composer/MessageComposer';
import { useMessenger } from './state/messenger-context';
import { alsoInChannelLabel } from './thread/thread-target';

const readOnlyReason = (archived: boolean, canWrite: boolean): string | null => {
  if (archived) {
    return 'Konverzácia je archivovaná.';
  }
  return canWrite ? null : 'Pripojenie je iba na čítanie.';
};

const composerLabel = (conversation: ChatConversation, inThread: boolean): string => {
  if (inThread) {
    return 'Odpovedať vo vlákne';
  }
  return isChatChannel(conversation)
    ? `Napísať do ${chatConversationTitle(conversation)}`
    : 'Napísať do konverzácie';
};

export interface ConversationComposerProps {
  readonly threadTs: ChatTs | null;
  readonly autoFocus?: boolean;
}

export function ConversationComposer({ threadTs, autoFocus = false }: ConversationComposerProps) {
  const { platform } = useAppContext();
  const { connection, conversation } = useMessenger();
  const { mutateAsync: send } = useSendChatMessage();
  const reason = readOnlyReason(conversation.archived, connection.canWrite);
  if (reason !== null) {
    return (
      <div className="cm-ro">
        <Icon name="lock" size={13} />
        <span>{reason}</span>
        <Button
          variant="ghost"
          onClick={() => {
            platform.openExternal(chatConversationUrl({ connection, conversation }));
          }}
        >
          Otvoriť v Slacku
        </Button>
      </div>
    );
  }
  const inThread = threadTs !== null;
  return (
    <MessageComposer
      target={{ conversationId: conversation.id, threadTs }}
      label={composerLabel(conversation, inThread)}
      alsoLabel={inThread ? alsoInChannelLabel(conversation.kind) : null}
      autoFocus={autoFocus}
      send={send}
    />
  );
}
