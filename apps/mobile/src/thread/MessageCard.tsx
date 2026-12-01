import { messageTimeLabel } from '@relay/client';
import type { Message } from '@relay/shared';
import { Avatar } from '@relay/ui';
import { useId } from 'react';
import { useDependencies } from '../composition/dependencies-context';
import { recipientsLabel, senderLabel } from './message-people';
import { MessageContent } from './MessageContent';
import { isOwnMessage } from './own-emails';

export interface MessageCardProps {
  readonly message: Message;
  readonly ownEmails: ReadonlySet<string>;
  readonly open: boolean;
  readonly onToggle?: () => void;
}

export function MessageCard({ message, ownEmails, open, onToggle }: MessageCardProps) {
  const snippetId = useId();
  const { now } = useDependencies();
  const sender = senderLabel(message, ownEmails);
  const recipients = recipientsLabel(message, ownEmails);
  const time = messageTimeLabel(message.date, now());
  const name = isOwnMessage(message, ownEmails) ? 'Tvoja správa' : `Správa od ${sender}`;
  const label = [name, recipients, time].filter((part) => part !== null).join(', ');
  const head = (
    <>
      <Avatar
        name={message.from?.name ?? message.from?.email ?? '?'}
        seed={message.from?.email ?? undefined}
      />
      <span className="m-message-who">
        <b>{sender}</b>
        <small id={snippetId}>{open ? recipients : message.snippet}</small>
      </span>
      <time dateTime={message.date}>{time}</time>
    </>
  );
  return (
    <article className="m-message" aria-label={label}>
      {onToggle === undefined ? (
        <div className="m-message-head">{head}</div>
      ) : (
        <button
          type="button"
          className="m-message-head"
          aria-expanded={open}
          aria-label={label}
          aria-describedby={open ? undefined : snippetId}
          onClick={onToggle}
        >
          {head}
        </button>
      )}
      {open ? <MessageContent message={message} /> : null}
    </article>
  );
}
