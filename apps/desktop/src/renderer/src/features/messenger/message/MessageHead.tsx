import { dayDiff, hm, messageTimeLabel } from '@relay/client';
import type { ChatMessage } from '@relay/shared';
import { AuthorLine } from './AuthorLine';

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
    <AuthorLine
      name={message.authorName}
      isOwn={message.isOwn}
      at={message.sentAt}
      time={timeOf(props)}
      now={now}
    >
      {message.alsoInChannel ? <span className="cm-note">odpoveď vo vlákne</span> : null}
    </AuthorLine>
  );
}
