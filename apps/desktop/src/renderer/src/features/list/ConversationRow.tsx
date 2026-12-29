import { chatConversationTitle, isChatUnread } from '@relay/client';
import { cx, Icon } from '@relay/ui';
import type { ChatConversation } from '@relay/shared';
import { memo } from 'react';
import type { ConversationItem, ListItem } from '../mail/list-items';
import { conversationIcon } from '../sources/conversation-icon';
import { ConversationActions } from '../sources/ConversationActions';
import { Highlight } from './Highlight';
import type { RowContext, RowPosition } from './ListRow';

export interface ConversationRowProps {
  readonly item: ConversationItem;
  readonly selected: boolean;
  readonly context: RowContext;
  readonly onOpen: (item: ListItem) => void;
  readonly position: RowPosition;
}

const sameRow = (prev: ConversationRowProps, next: ConversationRowProps): boolean =>
  prev.item.conversation === next.item.conversation &&
  prev.item.connection === next.item.connection &&
  prev.selected === next.selected &&
  prev.onOpen === next.onOpen &&
  prev.context.time === next.context.time &&
  prev.context.query === next.context.query &&
  prev.position.index === next.position.index &&
  prev.position.setSize === next.position.setSize;

const unreadTitle = (unread: number, mentions: number): string =>
  mentions > 0
    ? `Neprečítané: ${String(unread)}, zmienky: ${String(mentions)}`
    : `Neprečítané: ${String(unread)}`;

const repeatsName = ({ kind, name, latest }: ChatConversation): boolean =>
  kind === 'direct' && latest?.authorName === name;

function ConversationRowItem({ item, selected, context, onOpen, position }: ConversationRowProps) {
  const { conversation, connection } = item;
  const { latest, unreadCount, mentionCount } = conversation;
  const unread = isChatUnread(conversation);
  const badge = mentionCount > 0 ? mentionCount : unreadCount;
  return (
    <div
      className={cx('a-row', 'chat-row', unread && 'unread', selected && 'sel')}
      data-row={item.key}
      title={`Slack, ${connection.workspaceName}`}
      role="option"
      aria-selected={selected}
      aria-posinset={position.index + 1}
      aria-setsize={position.setSize}
      onClick={() => {
        onOpen(item);
      }}
    >
      <span className={unread ? 'dot' : undefined} />
      <span className="who">
        <Icon name={conversationIcon(conversation.kind)} size={13} />
        <span className="who-n">
          <Highlight text={conversation.name} query={context.query} />
        </span>
        {unread ? (
          <small
            className={cx('chat-n', mentionCount > 0 && 'mention')}
            title={unreadTitle(unreadCount, mentionCount)}
          >
            {badge}
          </small>
        ) : null}
        <span className="sr-only">{`, ${chatConversationTitle(conversation)} v Slacku`}</span>
      </span>
      <span className="line">
        {latest === null ? (
          <span className="snip">Zatiaľ bez správ</span>
        ) : (
          <>
            {repeatsName(conversation) ? null : (
              <span className="subj">
                <Highlight text={latest.authorName} query={context.query} />
              </span>
            )}
            <span className="snip">
              <Highlight text={latest.text.replace(/\s+/g, ' ')} query={context.query} />
            </span>
          </>
        )}
      </span>
      <span className="when">
        <span className="chat-ws">{connection.workspaceName}</span>
        <time>{context.time}</time>
      </span>
      <span className="acts">
        <ConversationActions item={item} />
      </span>
    </div>
  );
}

export const ConversationRow = memo(ConversationRowItem, sameRow);
