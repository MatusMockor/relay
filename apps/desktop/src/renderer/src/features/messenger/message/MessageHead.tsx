import { dayDiff, hm, messageTimeLabel } from '@relay/client';
import type { ChatMessage } from '@relay/shared';

export interface MessageHeadProps {
  readonly message: ChatMessage;
  readonly inThread: boolean;
  readonly now: Date;
}

const timeOf = ({ message: { sentAt }, inThread, now }: MessageHeadProps): string => {
  const date = new Date(sentAt);
  return inThread && dayDiff(date, now) !== 0 ? messageTimeLabel(sentAt, now) : hm(date);
};

export function MessageHead(props: MessageHeadProps) {
  const { message, now } = props;
  return (
    <header className="cm-h">
      <b title={message.isOwn ? message.authorName : undefined}>
        {message.isOwn ? 'Ty' : message.authorName}
      </b>
      <time dateTime={message.sentAt} title={messageTimeLabel(message.sentAt, now)}>
        {timeOf(props)}
      </time>
      {message.alsoInChannel ? <span className="cm-note">odpoveď vo vlákne</span> : null}
    </header>
  );
}
