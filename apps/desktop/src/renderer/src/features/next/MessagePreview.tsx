import { listTimeLabel } from '@relay/client';
import { useChatThread } from '@relay/client/react';
import type { ChatMessage } from '@relay/shared';
import { Icon } from '@relay/ui';
import { SourceLogo } from '../connect/SourceLogo';
import { ChatBlocks } from '../messenger/content/ChatBlocks';
import { replyCountLabel } from '../messenger/message/reply-label';
import { MessengerContext } from '../messenger/state/messenger-context';
import { useMessengerValue } from '../messenger/state/use-messenger-value';
import { threadTsOf } from '../messenger/thread/thread-target';
import type { MessageItem } from './next-item';
import { conversationLabel } from './next-labels';
import { PreviewActions } from './PreviewActions';
import { SenderAvatar } from './SenderAvatar';
import { hasThread } from './use-open-next';
import { useSettled } from './use-settled';

interface MessageProps {
  readonly message: ChatMessage;
  readonly now: Date;
}

function MessageHead({ message, now }: MessageProps) {
  return (
    <span className="nx-by">
      <b>{message.authorName}</b>
      <time dateTime={message.sentAt}>{listTimeLabel(message.sentAt, now)}</time>
    </span>
  );
}

function MessageText({ message }: { readonly message: ChatMessage }) {
  const [file] = message.files;
  return (
    <>
      <ChatBlocks blocks={message.blocks} text={message.text} />
      {file === undefined ? null : (
        <p className="nx-file">
          <Icon name="clip" size={13} />
          {message.files.length === 1
            ? file.name
            : `${file.name} a ďalšie (${String(message.files.length - 1)})`}
        </p>
      )}
    </>
  );
}

function LastReply({ message, now }: MessageProps) {
  const thread = useChatThread(message.conversationId, threadTsOf(message));
  const last = thread.data?.at(-1);
  if (thread.isError) {
    return <p className="nx-quiet">Odpovede sa nepodarilo načítať.</p>;
  }
  if (last === undefined || last.id === message.id) {
    return null;
  }
  return (
    <div className="nx-reply">
      <MessageHead message={last} now={now} />
      <MessageText message={last} />
    </div>
  );
}

export interface MessagePreviewProps {
  readonly item: MessageItem;
  readonly now: Date;
  readonly onOpen: () => void;
}

export function MessagePreview({ item, now, onOpen }: MessagePreviewProps) {
  const { message, entry } = item;
  const context = useMessengerValue(entry);
  const settled = useSettled();
  const threaded = hasThread(item);
  return (
    <MessengerContext value={context}>
      <div className="nx-where">
        <SourceLogo source="slack" size={16} />
        <span>{entry.connection.workspaceName}</span>
        <i aria-hidden="true">/</i>
        <span>{conversationLabel(entry.conversation)}</span>
      </div>
      <div className="nx-author">
        <SenderAvatar message={message} provider={entry.connection.provider} />
        <MessageHead message={message} now={now} />
      </div>
      <MessageText message={message} />
      {message.replyCount === 0 ? null : (
        <button type="button" className="nx-replies" onClick={onOpen}>
          <Icon name="bubble" size={14} />
          {`${replyCountLabel(message.replyCount)} vo vlákne`}
        </button>
      )}
      {threaded && settled ? <LastReply message={message} now={now} /> : null}
      <PreviewActions
        label={threaded ? 'Otvoriť vlákno' : 'Otvoriť konverzáciu'}
        icon="reply"
        handOver={{ kind: 'slack', message }}
        onOpen={onOpen}
      />
    </MessengerContext>
  );
}
