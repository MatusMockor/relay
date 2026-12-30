import { type ChatConversationEntry, describeError } from '@relay/client';
import {
  useChatConnections,
  useChatConversationEntry,
  useChatConversations,
} from '@relay/client/react';
import type { ChatConnection, ChatConversationId, ChatMessage } from '@relay/shared';
import { useCallback } from 'react';
import { useChatOutage } from '../sources/use-chat-outage';
import { focusThreadComposer } from './composer/focus-composer';
import { ConversationComposer } from './ConversationComposer';
import { ConversationHeader } from './header/ConversationHeader';
import { ConversationMessages } from './ConversationMessages';
import type { MessageMenuExtension } from './message/message-actions';
import { MessageActionsProvider } from './message/MessageActionsProvider';
import { MessengerLoading, MessengerState } from './MessengerState';
import { MessengerContext } from './state/messenger-context';
import { useMessengerValue } from './state/use-messenger-value';
import { threadTsOf } from './thread/thread-target';
import { ThreadPane } from './thread/ThreadPane';
import { useChannelCovered } from './thread/use-channel-covered';
import { useOpenThread } from './thread/use-open-thread';

export interface ConversationViewProps {
  readonly conversationId: ChatConversationId;
  readonly messageExtensions?: readonly MessageMenuExtension[];
}

const NO_EXTENSIONS: readonly MessageMenuExtension[] = [];

const failureText = ({ status, lastError }: ChatConnection): string | null => {
  if (status !== 'error') {
    return null;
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
  const { threadTs, threadTarget, target, visiting, setThread, leaveTarget, enterChannel } =
    useOpenThread(entry.conversation.id);
  const { channel, covered } = useChannelCovered(threadTs);
  const openThread = useCallback(
    (message: ChatMessage) => {
      const next = threadTsOf(message);
      if (next === threadTs) {
        focusThreadComposer();
        return;
      }
      setThread(next);
    },
    [setThread, threadTs],
  );
  const hidden = covered && threadTs !== null;
  const outage = useChatOutage(entry.connection);
  const status = outage ?? failureText(entry.connection);
  return (
    <MessengerContext value={value}>
      <MessageActionsProvider onOpenThread={openThread}>
        <div className="cm-view">
          <section
            ref={channel}
            className="cm-conv"
            aria-label="Konverzácia"
            inert={hidden}
            onPointerDown={enterChannel}
            onWheel={enterChannel}
            onKeyDown={enterChannel}
          >
            {status === null ? null : (
              <p className="cm-status" role="status">
                {status}
              </p>
            )}
            <ConversationHeader connection={entry.connection} conversation={entry.conversation} />
            <ConversationMessages
              extensions={extensions}
              target={target}
              inSight={!visiting && !covered}
              openThreadTs={threadTs}
              onNewest={leaveTarget}
            />
            <ConversationComposer threadTs={null} />
          </section>
          {threadTs === null ? null : (
            <ThreadPane
              key={threadTs}
              threadTs={threadTs}
              target={threadTarget}
              extensions={extensions}
              alone={hidden}
              onClose={() => {
                setThread(null);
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
