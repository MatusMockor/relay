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
  const { latestReplyAt, replyCount } = message;
  return (
    <button
      type="button"
      className="cm-act"
      title={
        latestReplyAt === null ? undefined : `Posledná ${messageTimeLabel(latestReplyAt, now)}`
      }
      onClick={() => {
        openThread(message);
      }}
    >
      <Icon name="bubble" size={14} />
      {replyCountLabel(replyCount)}
    </button>
  );
}
