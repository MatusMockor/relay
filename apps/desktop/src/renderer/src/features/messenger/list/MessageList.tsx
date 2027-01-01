import type { ChatTs } from '@relay/shared';
import { useEffect, useState } from 'react';
import type { ConversationEntry } from '../entries/conversation-entries';
import { ChatMessageView } from '../message/ChatMessageView';
import type { MessageMenuExtension } from '../message/message-actions';
import { EntryLine } from './EntryLine';
import { FeedFrame } from './FeedFrame';
import { PADDING_END } from './use-feed-virtualizer';
import { useMessageCommandKeys } from './use-message-command-keys';
import { useMessageFocus } from './use-message-focus';
import { useMessageVirtualizer } from './use-message-virtualizer';
import { type OlderMessages, useOlderMessages } from './use-older-messages';
import { type MessageListTarget, useTargetMessage } from './use-target-message';

export interface MessageListProps {
  readonly label: string;
  readonly startText: string;
  readonly entries: readonly ConversationEntry[];
  readonly older: OlderMessages;
  readonly inThread: boolean;
  readonly openThreadTs: ChatTs | null;
  readonly target: MessageListTarget | null;
  readonly onNewest?: (() => void) | undefined;
  readonly now: Date;
  readonly extensions: readonly MessageMenuExtension[];
  readonly onAtEnd?: (atEnd: boolean) => void;
}

export function MessageList({
  label,
  startText,
  entries,
  older,
  inThread,
  openThreadTs,
  target,
  onNewest,
  now,
  extensions,
  onAtEnd,
}: MessageListProps) {
  const commands = useMessageCommandKeys(inThread, extensions);
  const [editing, setEditing] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const feed = useMessageVirtualizer(entries, [active, editing], target !== null);
  const { scrollRef, virtualizer } = feed;
  const focus = useMessageFocus({
    entries,
    active,
    setActive,
    container: scrollRef,
    reveal: (index) => {
      virtualizer.scrollToIndex(index, { align: 'auto' });
    },
    commands,
  });
  const marked = useTargetMessage({
    entries,
    target,
    reveal: (index) => {
      virtualizer.scrollToIndex(index, { align: 'center' });
    },
    focus: focus.focus,
  });
  useOlderMessages(older, virtualizer.range?.startIndex ?? -1);
  const newestVisible = virtualizer.isAtEnd(PADDING_END);
  useEffect(() => {
    onAtEnd?.(newestVisible);
  }, [newestVisible, onAtEnd]);
  return (
    <FeedFrame
      label={label}
      feed={feed}
      older={older}
      onNewest={onNewest}
      renderRow={(index) => {
        const entry = entries[index];
        if (entry === undefined) {
          return null;
        }
        return entry.kind === 'message' ? (
          <ChatMessageView
            message={entry.message}
            grouped={entry.grouped}
            inThread={inThread}
            active={focus.tabStop === entry.key}
            editing={editing === entry.key}
            marked={marked === entry.key}
            opened={entry.message.ts === openThreadTs}
            now={now}
            extensions={extensions}
            onEdit={setEditing}
            onActivate={setActive}
            onMessageKey={focus.onKey}
          />
        ) : (
          <EntryLine entry={entry} startText={startText} />
        );
      }}
    />
  );
}
