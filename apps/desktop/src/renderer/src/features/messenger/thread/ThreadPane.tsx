import { chatConversationTitle, describeError } from '@relay/client';
import { useChatThread } from '@relay/client/react';
import type { ChatMessage, ChatTs } from '@relay/shared';
import { Icon, IconButton } from '@relay/ui';
import { useMemo } from 'react';
import { ConversationComposer } from '../ConversationComposer';
import { conversationEntries } from '../entries/conversation-entries';
import { MessageList } from '../list/MessageList';
import { NO_OLDER_MESSAGES } from '../list/use-older-messages';
import type { MessageMenuExtension } from '../message/message-actions';
import { MessengerLoading, MessengerState } from '../MessengerState';
import { useMessenger } from '../state/messenger-context';
import { useToday } from '../state/use-today';
import { useThreadEscape } from './use-thread-escape';

export interface ThreadPaneProps {
  readonly threadTs: ChatTs;
  readonly extensions: readonly MessageMenuExtension[];
  readonly onClose: () => void;
}

function ThreadMessages({
  messages,
  extensions,
}: {
  readonly messages: readonly ChatMessage[];
  readonly extensions: readonly MessageMenuExtension[];
}) {
  const now = useToday();
  const entries = useMemo(
    () => conversationEntries({ messages, unreadAfter: null, complete: false, now }),
    [messages, now],
  );
  return (
    <MessageList
      label="Správy vo vlákne"
      startText=""
      entries={entries}
      older={NO_OLDER_MESSAGES}
      inThread
      now={now}
      extensions={extensions}
    />
  );
}

function ThreadBody({ threadTs, extensions }: Pick<ThreadPaneProps, 'threadTs' | 'extensions'>) {
  const { conversation } = useMessenger();
  const { data: messages, error, refetch } = useChatThread(conversation.id, threadTs);
  if (messages !== undefined && messages.length > 0) {
    return (
      <>
        <ThreadMessages messages={messages} extensions={extensions} />
        <ConversationComposer threadTs={threadTs} />
      </>
    );
  }
  if (error !== null) {
    return (
      <MessengerState
        failed
        title="Vlákno sa nenačítalo"
        text={describeError(error)}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  if (messages === undefined) {
    return <MessengerLoading label="Načítavam vlákno…" />;
  }
  return <MessengerState title="Vlákno už neexistuje" text="Pôvodná správa bola vymazaná." />;
}

export function ThreadPane({ threadTs, extensions, onClose }: ThreadPaneProps) {
  const { conversation } = useMessenger();
  useThreadEscape(onClose);
  return (
    <aside className="cm-thread" aria-label="Vlákno">
      <header className="cm-thread-h">
        <h2>Vlákno</h2>
        <span>{chatConversationTitle(conversation)}</span>
        <IconButton label="Zavrieť vlákno" shortcut={['Esc']} onClick={onClose}>
          <Icon name="x" />
        </IconButton>
      </header>
      <ThreadBody threadTs={threadTs} extensions={extensions} />
    </aside>
  );
}
