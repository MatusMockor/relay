import { chatConversationTitle, hm, messageTimeLabel } from '@relay/client';
import type { ChatMessage } from '@relay/shared';
import { cx } from '@relay/ui';
import { type KeyboardEvent, memo, type MouseEvent, useMemo } from 'react';
import { chatQuoteSource } from '../../quote-selection/quote-source';
import { QuoteSourceContext } from '../../quote-selection/quote-source-context';
import { ChatBlocks } from '../content/ChatBlocks';
import { MessageFiles } from '../files/MessageFiles';
import { useBeingEdited } from '../state/edited-messages';
import { useMessenger } from '../state/messenger-context';
import { editableText } from './editable-text';
import { MemberAvatar } from './MemberAvatar';
import { mentionsSelf } from './mentions-self';
import {
  type MessageMenuExtension,
  visibleExtensions,
  type VisibleExtension,
} from './message-actions';
import { MessageEditor } from './MessageEditor';
import { MessageHead } from './MessageHead';
import { MessageLinks } from './MessageLinks';
import { MessageToolbar } from './MessageToolbar';
import { ReactionBar } from './ReactionBar';
import { selectedTextIn } from './selected-text';
import { useMessageMenu } from './use-message-menu';

export interface ChatMessageViewProps {
  readonly message: ChatMessage;
  readonly grouped: boolean;
  readonly inThread: boolean;
  readonly active: boolean;
  readonly editing: boolean;
  readonly marked: boolean;
  readonly opened: boolean;
  readonly now: Date;
  readonly extensions: readonly MessageMenuExtension[];
  readonly onEdit: (messageId: string | null) => void;
  readonly onActivate: (messageId: string) => void;
  readonly onMessageKey: (event: KeyboardEvent, message: ChatMessage) => void;
}

const NO_ACTIONS: readonly VisibleExtension[] = [];
const NO_EXTENSIONS: readonly MessageMenuExtension[] = [];

function ChatMessageRow({
  message,
  grouped,
  inThread,
  active,
  editing: requested,
  marked,
  opened,
  now,
  extensions: added,
  onEdit,
  onActivate,
  onMessageKey,
}: ChatMessageViewProps) {
  const { connection, conversation, memberName } = useMessenger();
  const title = chatConversationTitle(conversation);
  const source = useMemo(() => chatQuoteSource(message, title), [message, title]);
  const draft = requested ? editableText(message, memberName) : null;
  const editing = draft !== null;
  const extensions = useBeingEdited(message.id) || editing ? NO_EXTENSIONS : added;
  const offered = useMemo(
    () => (message.isSystem ? NO_ACTIONS : visibleExtensions(extensions)),
    [extensions, message.isSystem],
  );
  const prominent = opened || mentionsSelf(message, connection.selfMemberId);
  const openMenu = useMessageMenu({
    message,
    inThread,
    extensions,
    onEdit: () => {
      onEdit(message.id);
    },
  });
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const { clientX: x, clientY: y } = event;
    openMenu({ left: x, right: x, top: y, bottom: y }, selectedTextIn(event.currentTarget));
  };
  return (
    <article
      className={cx(
        'cm',
        grouped && 'grouped',
        message.isSystem && 'sys',
        editing && 'editing',
        marked && 'marked',
        opened && !inThread && 'on',
      )}
      data-message={message.id}
      tabIndex={active ? 0 : -1}
      aria-label={`${message.authorName}, ${messageTimeLabel(message.sentAt, now)}`}
      onContextMenu={editing ? undefined : onContextMenu}
      onFocus={() => {
        onActivate(message.id);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        onMessageKey(event, message);
      }}
    >
      <div className="cm-side">
        {grouped ? (
          <time dateTime={message.sentAt}>{hm(new Date(message.sentAt))}</time>
        ) : (
          <MemberAvatar
            name={message.authorName}
            seed={message.authorId ?? message.authorName}
            url={message.authorAvatarUrl}
          />
        )}
      </div>
      <div className="cm-main">
        {grouped ? null : <MessageHead message={message} inThread={inThread} now={now} />}
        {editing ? (
          <MessageEditor
            message={message}
            initial={draft}
            onClose={() => {
              onEdit(null);
            }}
          />
        ) : (
          <QuoteSourceContext value={source}>
            <ChatBlocks blocks={message.blocks} text={message.text} />
          </QuoteSourceContext>
        )}
        {message.editedAt === null || editing ? null : <span className="cm-note">upravené</span>}
        <MessageFiles message={message} />
        <ReactionBar message={message} />
        <MessageLinks
          message={message}
          inThread={inThread}
          now={now}
          extensions={prominent ? offered : NO_ACTIONS}
        />
      </div>
      {editing ? null : (
        <MessageToolbar
          message={message}
          inThread={inThread}
          active={active}
          extensions={prominent ? NO_ACTIONS : offered}
          onMenu={(anchor) => {
            openMenu(anchor, '');
          }}
        />
      )}
    </article>
  );
}

export const ChatMessageView = memo(ChatMessageRow);
