import { messageTimeLabel } from '@relay/client';
import type { ChatMessage } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useMessageActions } from './message-actions';
import { replyCountLabel } from './reply-label';

export function ReplySummary({
  message,
  now,
}: {
  readonly message: ChatMessage;
  readonly now: Date;
}) {
  const { openThread } = useMessageActions();
  if (message.replyCount === 0) {
    return null;
  }
  return (
    <button
      type="button"
      className="cm-replies"
      onClick={() => {
        openThread(message);
      }}
    >
      <Icon name="reply" size={13} />
      <b>{replyCountLabel(message.replyCount)}</b>
      {message.latestReplyAt === null ? null : (
        <span>{`posledná ${messageTimeLabel(message.latestReplyAt, now)}`}</span>
      )}
    </button>
  );
}
