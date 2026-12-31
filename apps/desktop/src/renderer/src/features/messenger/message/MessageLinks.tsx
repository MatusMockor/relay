import type { ChatMessage } from '@relay/shared';
import { Icon } from '@relay/ui';
import { rectOf } from '../../folders/rect';
import type { VisibleExtension } from './message-actions';
import { ReplySummary } from './ReplySummary';

export interface MessageLinksProps {
  readonly message: ChatMessage;
  readonly inThread: boolean;
  readonly now: Date;
  readonly extensions: readonly VisibleExtension[];
}

export function MessageLinks({ message, inThread, now, extensions }: MessageLinksProps) {
  const replies = !inThread && message.replyCount > 0;
  if (!replies && extensions.length === 0) {
    return null;
  }
  return (
    <div className="cm-links">
      {replies ? <ReplySummary message={message} now={now} /> : null}
      {extensions.map(({ id, shortcut, run }) => (
        <button
          key={id}
          type="button"
          className="cm-act"
          onClick={(event) => {
            run(message, rectOf(event.currentTarget));
          }}
        >
          <Icon name={shortcut.icon} size={14} />
          {shortcut.label}
        </button>
      ))}
    </div>
  );
}
