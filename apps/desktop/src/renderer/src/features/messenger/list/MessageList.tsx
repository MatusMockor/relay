import { useEffect, useState } from 'react';
import type { ConversationEntry } from '../entries/conversation-entries';
import { ChatMessageView } from '../message/ChatMessageView';
import { type MessageMenuExtension, useMessageActions } from '../message/message-actions';
import { ListEdge } from './ListEdge';
import { useMessageFocus } from './use-message-focus';
import { END_THRESHOLD, PADDING_END, useMessageVirtualizer } from './use-message-virtualizer';
import { type OlderMessages, useOlderMessages } from './use-older-messages';
import { type MessageListTarget, useTargetMessage } from './use-target-message';

export interface MessageListProps {
  readonly label: string;
  readonly startText: string;
  readonly entries: readonly ConversationEntry[];
  readonly older: OlderMessages;
  readonly inThread: boolean;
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
  target,
  onNewest,
  now,
  extensions,
  onAtEnd,
}: MessageListProps) {
  const { openThread } = useMessageActions();
  const [editing, setEditing] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const { scrollRef, virtualizer } = useMessageVirtualizer(
    entries,
    [active, editing],
    target !== null,
  );
  const focus = useMessageFocus({
    entries,
    active,
    setActive,
    container: scrollRef,
    reveal: (index) => {
      virtualizer.scrollToIndex(index, { align: 'auto' });
    },
    onOpen: (message) => {
      if (inThread || message.isSystem) {
        return;
      }
      openThread(message);
    },
  });
  const marked = useTargetMessage({
    entries,
    target,
    reveal: (index) => {
      virtualizer.scrollToIndex(index, { align: 'center' });
    },
    focus: focus.focus,
  });
  const items = virtualizer.getVirtualItems();
  useOlderMessages(older, virtualizer.range?.startIndex ?? -1);
  const newestVisible = virtualizer.isAtEnd(PADDING_END);
  useEffect(() => {
    onAtEnd?.(newestVisible);
  }, [newestVisible, onAtEnd]);
  return (
    <div className="cm-wrap">
      <ListEdge older={older} />
      <div className="cm-list" ref={scrollRef}>
        <div
          className="cm-items"
          role="feed"
          aria-label={label}
          aria-busy={older.loading}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {items.map((item) => {
            const entry = entries[item.index];
            return entry === undefined ? null : (
              <div
                key={item.key}
                ref={virtualizer.measureElement}
                data-index={item.index}
                className="cm-slot"
                style={{ top: item.start }}
              >
                {entry.kind === 'message' ? (
                  <ChatMessageView
                    message={entry.message}
                    grouped={entry.grouped}
                    inThread={inThread}
                    active={focus.tabStop === entry.key}
                    editing={editing === entry.key}
                    marked={marked === entry.key}
                    now={now}
                    extensions={extensions}
                    onEdit={setEditing}
                    onActivate={setActive}
                    onMessageKey={focus.onKey}
                  />
                ) : (
                  <EntryLine entry={entry} startText={startText} />
                )}
              </div>
            );
          })}
        </div>
      </div>
      {virtualizer.isAtEnd(END_THRESHOLD) && onNewest === undefined ? null : (
        <button
          type="button"
          className="btn cm-jump"
          onClick={
            onNewest ??
            (() => {
              virtualizer.scrollToEnd();
            })
          }
        >
          Na najnovšie
        </button>
      )}
    </div>
  );
}

function EntryLine({
  entry,
  startText,
}: {
  readonly entry: Exclude<ConversationEntry, { kind: 'message' }>;
  readonly startText: string;
}) {
  if (entry.kind === 'start') {
    return <p className="cm-start">{startText}</p>;
  }
  if (entry.kind === 'unread') {
    return (
      <div className="cm-line new" role="separator" aria-label="Nové správy">
        <span>Nové správy</span>
      </div>
    );
  }
  return (
    <div className="cm-line" role="separator" aria-label={entry.label}>
      <span>{entry.label}</span>
    </div>
  );
}
