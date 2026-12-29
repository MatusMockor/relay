import { describeError } from '@relay/client';
import { useChatMessages } from '@relay/client/react';
import { type ChatMessage, type ChatTs, isUnreadChatMessage } from '@relay/shared';
import { useMemo, useState } from 'react';
import { conversationEntries } from './entries/conversation-entries';
import { MessageList } from './list/MessageList';
import type { OlderMessages } from './list/use-older-messages';
import type { MessageMenuExtension } from './message/message-actions';
import { useReadMarker } from './read/use-read-marker';
import { MessengerLoading, MessengerState } from './MessengerState';
import { useMessenger } from './state/messenger-context';
import { useToday } from './state/use-today';

const START_TEXT = 'Tu sa začína načítaná história. Staršie správy nájdeš v Slacku.';

const unreadBoundary = (
  lastReadTs: ChatTs | null,
  messages: readonly ChatMessage[],
): ChatTs | null => {
  if (lastReadTs === null) {
    return null;
  }
  const unread = messages.some((message) => isUnreadChatMessage(message, lastReadTs));
  return unread ? lastReadTs : null;
};

interface LoadedMessagesProps {
  readonly messages: readonly ChatMessage[];
  readonly older: OlderMessages;
  readonly extensions: readonly MessageMenuExtension[];
}

function LoadedMessages({ messages, older, extensions }: LoadedMessagesProps) {
  const { conversation } = useMessenger();
  const now = useToday();
  const [unreadAfter] = useState(() => unreadBoundary(conversation.lastReadTs, messages));
  const [atEnd, setAtEnd] = useState(false);
  useReadMarker(messages, atEnd);
  const complete = !older.hasMore;
  const entries = useMemo(
    () => conversationEntries({ messages, unreadAfter, complete, now }),
    [messages, unreadAfter, complete, now],
  );
  return (
    <MessageList
      label="Správy"
      startText={START_TEXT}
      entries={entries}
      older={older}
      inThread={false}
      now={now}
      extensions={extensions}
      onAtEnd={setAtEnd}
    />
  );
}

export function ConversationMessages({
  extensions,
}: {
  readonly extensions: readonly MessageMenuExtension[];
}) {
  const { conversation } = useMessenger();
  const query = useChatMessages(conversation.id);
  if (query.messages.length > 0) {
    return (
      <LoadedMessages
        messages={query.messages}
        older={{
          hasMore: query.hasOlder,
          loading: query.loadingOlder,
          failed: query.olderFailed,
          load: () => {
            void query.loadOlder({ cancelRefetch: false });
          },
        }}
        extensions={extensions}
      />
    );
  }
  if (query.error !== null) {
    return (
      <MessengerState
        failed
        title="Správy sa nenačítali"
        text={describeError(query.error)}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (query.isPending) {
    return <MessengerLoading label="Načítavam správy…" />;
  }
  return (
    <MessengerState title="Zatiaľ tu nie sú žiadne správy" text="Nové správy sa tu objavia samé." />
  );
}
