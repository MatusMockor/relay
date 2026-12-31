import { describeError } from '@relay/client';
import { type ChatMessage, type ChatTs, isUnreadChatMessage } from '@relay/shared';
import { useMemo, useState } from 'react';
import { conversationEntries } from './entries/conversation-entries';
import { MessageList } from './list/MessageList';
import type { OlderMessages } from './list/use-older-messages';
import type { MessageMenuExtension } from './message/message-actions';
import { useReadMarker } from './read/use-read-marker';
import { MessengerLoading, MessengerState } from './MessengerState';
import type { MessageTarget } from './state/message-target';
import { useMessenger } from './state/messenger-context';
import { type ChatHistory, useTargetedHistory } from './state/use-targeted-history';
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
  readonly history: ChatHistory;
  readonly target: MessageTarget | null;
  readonly inSight: boolean;
  readonly openThreadTs: ChatTs | null;
  readonly extensions: readonly MessageMenuExtension[];
  readonly onNewest: () => void;
}

const olderOf = (history: ChatHistory): OlderMessages => ({
  hasMore: history.hasOlder,
  loading: history.loadingOlder,
  failed: history.olderFailed,
  load: () => {
    void history.loadOlder({ cancelRefetch: false });
  },
});

function LoadedMessages({
  history,
  target,
  inSight,
  openThreadTs,
  extensions,
  onNewest,
}: LoadedMessagesProps) {
  const { messages, hasNewer, hasOlder } = history;
  const { conversation } = useMessenger();
  const now = useToday();
  const [unreadAfter] = useState(() =>
    hasNewer ? null : unreadBoundary(conversation.lastReadTs, messages),
  );
  const [atEnd, setAtEnd] = useState(false);
  useReadMarker(messages, inSight && atEnd && !hasNewer);
  const complete = !hasOlder;
  const entries = useMemo(
    () => conversationEntries({ messages, unreadAfter, complete, now }),
    [messages, unreadAfter, complete, now],
  );
  return (
    <MessageList
      label="Správy"
      startText={START_TEXT}
      entries={entries}
      older={olderOf(history)}
      inThread={false}
      openThreadTs={openThreadTs}
      target={target === null ? null : { ...target, settled: true }}
      onNewest={hasNewer ? onNewest : undefined}
      now={now}
      extensions={extensions}
      onAtEnd={setAtEnd}
    />
  );
}

export interface ConversationMessagesProps {
  readonly extensions: readonly MessageMenuExtension[];
  readonly target: MessageTarget | null;
  readonly inSight: boolean;
  readonly openThreadTs: ChatTs | null;
  readonly onNewest: () => void;
}

export function ConversationMessages({
  extensions,
  target,
  inSight,
  openThreadTs,
  onNewest,
}: ConversationMessagesProps) {
  const { conversation } = useMessenger();
  const { history, around } = useTargetedHistory(conversation.id, target, onNewest);
  if (history.messages.length > 0) {
    return (
      <LoadedMessages
        key={around ?? 'newest'}
        history={history}
        target={target}
        inSight={inSight}
        openThreadTs={openThreadTs}
        extensions={extensions}
        onNewest={onNewest}
      />
    );
  }
  if (history.error !== null) {
    return (
      <MessengerState
        failed
        title="Správy sa nenačítali"
        text={describeError(history.error)}
        onRetry={() => {
          void history.refetch();
        }}
      />
    );
  }
  if (history.isPending) {
    return <MessengerLoading label="Načítavam správy…" />;
  }
  return (
    <MessengerState title="Zatiaľ tu nie sú žiadne správy" text="Nové správy sa tu objavia samé." />
  );
}
