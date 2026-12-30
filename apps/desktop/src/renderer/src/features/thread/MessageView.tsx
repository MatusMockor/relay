import { messageTimeLabel } from '@relay/client';
import { isBodyLocal, type Message, type MessageId } from '@relay/shared';
import { Avatar, Icon, IconButton } from '@relay/ui';
import { memo, useMemo } from 'react';
import { AttachmentList } from '../attachments/AttachmentList';
import { MessageBody } from './MessageBody';
import { MessageCopies } from './MessageCopies';
import { mailQuoteSource } from '../quote-selection/quote-source';
import { QuoteSourceContext } from '../quote-selection/quote-source-context';
import { MeAvatar } from '../shell/MeAvatar';
import { RemoteBody } from './RemoteBody';

export interface MessageViewProps {
  readonly message: Message;
  readonly mine: boolean;
  readonly recipientName: string;
  readonly onCollapse?: (messageId: MessageId) => void;
  readonly onForward?: (messageId: MessageId) => void;
}

function MessageViewCard({
  message,
  mine,
  recipientName,
  onCollapse,
  onForward,
}: MessageViewProps) {
  const source = useMemo(() => mailQuoteSource(message), [message]);
  const name = mine ? 'Ty' : (message.from?.name ?? message.from?.email ?? 'Neznámy');
  const header = (
    <>
      {mine ? (
        <MeAvatar name={message.from?.name ?? message.from?.email} />
      ) : (
        <Avatar
          name={message.from?.name ?? message.from?.email ?? '?'}
          seed={message.from?.email}
        />
      )}
      <div>
        <b>{name}</b>
        <small>{mine ? `pre ${recipientName}` : 'pre teba'}</small>
        <MessageCopies message={message} />
      </div>
      <time dateTime={message.date}>{messageTimeLabel(message.date, new Date())}</time>
    </>
  );
  return (
    <article className={`msg${mine ? ' mine' : ''}`} aria-label={`Správa od ${name}`}>
      <div className="mh">
        {onCollapse === undefined ? (
          <div className="mh-main">{header}</div>
        ) : (
          <button
            type="button"
            className="mh-main"
            onClick={() => {
              onCollapse(message.id);
            }}
          >
            {header}
          </button>
        )}
        {onForward === undefined ? null : (
          <IconButton
            label="Preposlať túto správu"
            onClick={() => {
              onForward(message.id);
            }}
          >
            <Icon name="forwardMail" />
          </IconButton>
        )}
      </div>
      <QuoteSourceContext value={source}>
        {isBodyLocal(message) ? (
          <MessageBody
            subject={message.subject}
            snippet={message.snippet}
            textBody={message.textBody}
            htmlBody={message.htmlBody}
          />
        ) : (
          <RemoteBody message={message} />
        )}
      </QuoteSourceContext>
      <AttachmentList attachments={message.attachments} />
    </article>
  );
}

export const MessageView = memo(MessageViewCard);

function CollapsedMessageRow({
  message,
  mine,
  onExpand,
}: {
  readonly message: Message;
  readonly mine: boolean;
  readonly onExpand: (messageId: MessageId) => void;
}) {
  return (
    <button
      type="button"
      className="m-c"
      onClick={() => {
        onExpand(message.id);
      }}
    >
      {mine ? (
        <MeAvatar size="sm" name={message.from?.name ?? message.from?.email} />
      ) : (
        <Avatar
          name={message.from?.name ?? message.from?.email ?? '?'}
          seed={message.from?.email}
          size="sm"
        />
      )}
      <b>{mine ? 'Ty' : (message.from?.name ?? message.from?.email)}</b>
      <span className="s">{message.snippet}</span>
      <time>{messageTimeLabel(message.date, new Date())}</time>
    </button>
  );
}

export const CollapsedMessage = memo(CollapsedMessageRow);
