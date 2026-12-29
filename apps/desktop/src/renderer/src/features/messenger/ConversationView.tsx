import { type ChatConversationEntry, describeError } from '@relay/client';
import {
  useChatConnections,
  useChatConversationEntry,
  useChatConversations,
} from '@relay/client/react';
import type { ChatConnection, ChatConversationId, ChatMessage, ChatTs } from '@relay/shared';
import { useCallback, useState } from 'react';
import { ConversationComposer } from './ConversationComposer';
import { ConversationMessages } from './ConversationMessages';
import type { MessageMenuExtension } from './message/message-actions';
import { MessageActionsProvider } from './message/MessageActionsProvider';
import { MessengerLoading, MessengerState } from './MessengerState';
import { MessengerContext } from './state/messenger-context';
import { useMessengerValue } from './state/use-messenger-value';
import { threadTsOf } from './thread/thread-target';
import { ThreadPane } from './thread/ThreadPane';

export interface ConversationViewProps {
  readonly conversationId: ChatConversationId;
  readonly messageExtensions?: readonly MessageMenuExtension[];
}

const NO_EXTENSIONS: readonly MessageMenuExtension[] = [];

const statusText = ({ status, lastError }: ChatConnection): string | null => {
  if (status === 'ok') {
    return null;
  }
  if (status === 'connecting') {
    return 'Pripájam sa k Slacku. Zatiaľ vidíš uložené správy.';
  }
  const reason = lastError === null ? '' : ` ${lastError}`;
  return `Slack nie je pripojený, vidíš uložené správy.${reason}`;
};

function OpenConversation({
  entry,
  extensions,
}: {
  readonly entry: ChatConversationEntry;
  readonly extensions: readonly MessageMenuExtension[];
}) {
  const value = useMessengerValue(entry);
  const [threadTs, setThreadTs] = useState<ChatTs | null>(null);
  const openThread = useCallback((message: ChatMessage) => {
    setThreadTs(threadTsOf(message));
  }, []);
  const { topic } = entry.conversation;
  const status = statusText(entry.connection);
  return (
    <MessengerContext value={value}>
      <MessageActionsProvider onOpenThread={openThread}>
        <div className="cm-view">
          <section className="cm-conv" aria-label="Konverzácia">
            {status === null ? null : (
              <p className="cm-status" role="status">
                {status}
              </p>
            )}
            {topic === null || topic === '' ? null : (
              <p className="cm-topic" title={topic}>
                {topic}
              </p>
            )}
            <ConversationMessages extensions={extensions} />
            <ConversationComposer threadTs={null} />
          </section>
          {threadTs === null ? null : (
            <ThreadPane
              key={threadTs}
              threadTs={threadTs}
              extensions={extensions}
              onClose={() => {
                setThreadTs(null);
              }}
            />
          )}
        </div>
      </MessageActionsProvider>
    </MessengerContext>
  );
}

function MissingConversation() {
  const connections = useChatConnections();
  const conversations = useChatConversations();
  const error = connections.error ?? conversations.error;
  if (error !== null) {
    return (
      <MessengerState
        failed
        title="Konverzácia sa nenačítala"
        text={describeError(error)}
        onRetry={() => {
          void connections.refetch();
          void conversations.refetch();
        }}
      />
    );
  }
  if (connections.isPending || conversations.isPending) {
    return <MessengerLoading label="Načítavam konverzáciu…" />;
  }
  return (
    <MessengerState
      title="Konverzácia už nie je dostupná"
      text="Pripojenie bolo odstránené alebo už v konverzácii nie si."
    />
  );
}

export function ConversationView({
  conversationId,
  messageExtensions = NO_EXTENSIONS,
}: ConversationViewProps) {
  const entry = useChatConversationEntry(conversationId);
  if (entry === null) {
    return <MissingConversation />;
  }
  return <OpenConversation key={conversationId} entry={entry} extensions={messageExtensions} />;
}
