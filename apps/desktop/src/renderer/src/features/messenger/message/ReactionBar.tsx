import type { ChatMessage, ChatReaction } from '@relay/shared';
import { cx, Icon, TooltipButton } from '@relay/ui';
import { EmojiGlyph } from '../../emoji/EmojiGlyph';
import { rectOf } from '../../folders/rect';
import { useMessenger } from '../state/messenger-context';
import { useMessageActions } from './message-actions';
import { reactionPeople } from './reaction-label';

function Reaction({
  message,
  reaction,
}: {
  readonly message: ChatMessage;
  readonly reaction: ChatReaction;
}) {
  const { connection, customEmoji, memberName } = useMessenger();
  const { react } = useMessageActions();
  const people = reactionPeople(reaction, memberName, connection.selfMemberId);
  const label = `:${reaction.name}: ${people}`;
  const content = (
    <>
      <EmojiGlyph name={reaction.name} customEmoji={customEmoji} />
      <span className="n">{reaction.count}</span>
    </>
  );
  if (!connection.canWrite) {
    return (
      <span className={cx('cm-re', reaction.mine && 'on')} title={label}>
        {content}
      </span>
    );
  }
  return (
    <TooltipButton
      tip={label}
      className={cx('cm-re', reaction.mine && 'on')}
      aria-label={`Reakcia ${reaction.name}, počet ${String(reaction.count)}`}
      aria-pressed={reaction.mine}
      onClick={() => {
        react(message, reaction.name, !reaction.mine);
      }}
    >
      {content}
    </TooltipButton>
  );
}

export function ReactionBar({ message }: { readonly message: ChatMessage }) {
  const { connection } = useMessenger();
  const { pickReaction } = useMessageActions();
  if (message.reactions.length === 0) {
    return null;
  }
  return (
    <div className="cm-res" role="group" aria-label="Reakcie">
      {message.reactions.map((reaction) => (
        <Reaction key={reaction.name} message={message} reaction={reaction} />
      ))}
      {connection.canWrite ? (
        <TooltipButton
          tip="Pridať reakciu"
          className="cm-re add"
          aria-label="Pridať ďalšiu reakciu"
          onClick={(event) => {
            pickReaction(message, rectOf(event.currentTarget));
          }}
        >
          <Icon name="plus" size={12} />
        </TooltipButton>
      ) : null}
    </div>
  );
}
