import type { ChatMessage } from '@relay/shared';
import { type AnchorRect, Icon, IconButton } from '@relay/ui';
import { rectOf } from '../../folders/rect';
import { MoreIcon, SmileIcon } from '../icons';
import { useMessenger } from '../state/messenger-context';
import { threadLabel } from './message-menu-items';
import { useMessageActions } from './message-actions';

export interface MessageToolbarProps {
  readonly message: ChatMessage;
  readonly inThread: boolean;
  readonly active: boolean;
  readonly onMenu: (anchor: AnchorRect) => void;
}

export function MessageToolbar({ message, inThread, active, onMenu }: MessageToolbarProps) {
  const { connection } = useMessenger();
  const { openThread, pickReaction } = useMessageActions();
  const tabIndex = active ? 0 : -1;
  const thread = inThread ? null : threadLabel(message, connection.canWrite);
  return (
    <div className="cm-tools" role="group" aria-label="Akcie so správou">
      {connection.canWrite && !message.isSystem ? (
        <IconButton
          label="Pridať reakciu"
          tabIndex={tabIndex}
          onClick={(event) => {
            pickReaction(message, rectOf(event.currentTarget));
          }}
        >
          <SmileIcon />
        </IconButton>
      ) : null}
      {thread === null ? null : (
        <IconButton
          label={thread}
          tabIndex={tabIndex}
          onClick={() => {
            openThread(message);
          }}
        >
          <Icon name="reply" />
        </IconButton>
      )}
      <IconButton
        label="Ďalšie akcie"
        aria-haspopup="menu"
        tabIndex={tabIndex}
        onClick={(event) => {
          onMenu(rectOf(event.currentTarget));
        }}
      >
        <MoreIcon />
      </IconButton>
    </div>
  );
}
