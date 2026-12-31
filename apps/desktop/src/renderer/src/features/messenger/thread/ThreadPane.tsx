import { describeError } from '@relay/client';
import { useChatThread } from '@relay/client/react';
import type { ChatMessage, ChatTs } from '@relay/shared';
import { Icon, IconButton } from '@relay/ui';
import { useMemo, useRef, useState } from 'react';
import { ConversationName } from '../../sources/ConversationName';
import { ConversationComposer } from '../ConversationComposer';
import { threadEntries } from '../entries/thread-entries';
import { MessageList } from '../list/MessageList';
import type { MessageListTarget } from '../list/use-target-message';
import { NO_OLDER_MESSAGES } from '../list/use-older-messages';
import type { MessageMenuExtension } from '../message/message-actions';
import { MessengerLoading, MessengerState } from '../MessengerState';
import { useThreadReadMarker } from '../read/use-thread-read-marker';
import type { MessageTarget } from '../state/message-target';
import { useMessenger } from '../state/messenger-context';
import { useToday } from '../state/use-today';
import { useFocusWhenAlone } from './use-focus-when-alone';
import { useThreadEscape } from './use-thread-escape';

export interface ThreadPaneProps {
  readonly threadTs: ChatTs;
  readonly target: MessageTarget | null;
  readonly extensions: readonly MessageMenuExtension[];
  readonly alone: boolean;
  readonly onClose: () => void;
}

function ThreadMessages({
  messages,
  threadTs,
  target,
  extensions,
}: {
  readonly messages: readonly ChatMessage[];
  readonly threadTs: ChatTs;
  readonly target: MessageListTarget | null;
  readonly extensions: readonly MessageMenuExtension[];
}) {
  const now = useToday();
  const [atEnd, setAtEnd] = useState(false);
  useThreadReadMarker(threadTs, messages, atEnd);
  const entries = useMemo(
    () => threadEntries({ messages, threadTs, now }),
    [messages, threadTs, now],
  );
  return (
    <MessageList
      label="Správy vo vlákne"
      startText=""
      entries={entries}
      older={NO_OLDER_MESSAGES}
      inThread
      openThreadTs={threadTs}
      target={target}
      now={now}
      extensions={extensions}
      onAtEnd={setAtEnd}
    />
  );
}

function ThreadBody({ threadTs, target, extensions }: Omit<ThreadPaneProps, 'alone' | 'onClose'>) {
  const { conversation } = useMessenger();
  const thread = useChatThread(conversation.id, threadTs);
  const { data: messages, error, refetch } = thread;
  const [opensOnMessage] = useState(target !== null);
  if (messages !== undefined && messages.length > 0) {
    return (
      <>
        <ThreadMessages
          messages={messages}
          threadTs={threadTs}
          target={target === null ? null : { ...target, settled: !thread.isFetching }}
          extensions={extensions}
        />
        <ConversationComposer threadTs={threadTs} autoFocus={!opensOnMessage} />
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

export function ThreadPane({ threadTs, target, extensions, alone, onClose }: ThreadPaneProps) {
  const { conversation } = useMessenger();
  const pane = useRef<HTMLElement>(null);
  useThreadEscape(onClose);
  useFocusWhenAlone(pane, alone);
  return (
    <aside ref={pane} className="cm-thread" aria-label="Vlákno" tabIndex={-1}>
      <header className="cm-thread-h">
        {alone ? (
          <IconButton label="Späť do konverzácie" shortcut={['Esc']} onClick={onClose}>
            <Icon name="back" />
          </IconButton>
        ) : null}
        <h2>Vlákno</h2>
        <ConversationName conversation={conversation} size={12} />
        {alone ? null : (
          <IconButton label="Zavrieť vlákno" shortcut={['Esc']} onClick={onClose}>
            <Icon name="x" />
          </IconButton>
        )}
      </header>
      <ThreadBody threadTs={threadTs} target={target} extensions={extensions} />
    </aside>
  );
}
