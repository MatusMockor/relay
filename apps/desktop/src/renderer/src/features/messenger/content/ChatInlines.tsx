import type { ChatInline } from '@relay/shared';
import { cx } from '@relay/ui';
import { EmojiGlyph } from '../../emoji/EmojiGlyph';
import { ConversationName } from '../../sources/ConversationName';
import { useMessenger } from '../state/messenger-context';
import { ChatLink } from './ChatLink';

type TextInline = Extract<ChatInline, { type: 'text' }>;

const BROADCAST_LABEL = { here: '@here', channel: '@channel', everyone: '@everyone' } as const;

const styleClass = (inline: TextInline): string | undefined => {
  const name = cx(inline.bold && 'b', inline.italic && 'i', inline.strike && 's');
  return name === '' ? undefined : name;
};

function InlineText({ inline }: { readonly inline: TextInline }) {
  const className = styleClass(inline);
  if (inline.code) {
    return <code className={className}>{inline.text}</code>;
  }
  if (className === undefined) {
    return inline.text;
  }
  return <span className={className}>{inline.text}</span>;
}

function MemberMention({ memberId, label }: { readonly memberId: string; readonly label: string }) {
  const { connection, memberName } = useMessenger();
  const name = memberName(memberId) ?? label;
  return (
    <span className={cx('cm-at', connection.selfMemberId === memberId && 'me')}>
      {`@${name.replace(/^@/, '')}`}
    </span>
  );
}

function ConversationMention({
  externalId,
  label,
}: {
  readonly externalId: string;
  readonly label: string;
}) {
  const { openConversationOf, conversationKindOf } = useMessenger();
  const name = label.replace(/^#/, '');
  const text =
    conversationKindOf(externalId) === 'privateChannel' ? (
      <ConversationName conversation={{ kind: 'privateChannel', name }} size={12} />
    ) : (
      `#${name}`
    );
  const open = openConversationOf(externalId);
  if (open === null) {
    return <span className="cm-at">{text}</span>;
  }
  return (
    <button type="button" className="cm-at" onClick={open}>
      {text}
    </button>
  );
}

function InlineEmoji({
  name,
  skinTone,
}: {
  readonly name: string;
  readonly skinTone: number | null;
}) {
  const { customEmoji } = useMessenger();
  return <EmojiGlyph name={name} customEmoji={customEmoji} skinTone={skinTone} />;
}

function Inline({ inline }: { readonly inline: ChatInline }) {
  switch (inline.type) {
    case 'text':
      return <InlineText inline={inline} />;
    case 'link':
      return <ChatLink url={inline.url}>{inline.text === '' ? inline.url : inline.text}</ChatLink>;
    case 'member':
      return <MemberMention memberId={inline.memberId} label={inline.label} />;
    case 'conversation':
      return <ConversationMention externalId={inline.externalId} label={inline.label} />;
    case 'group':
      return <span className="cm-at">{`@${inline.label.replace(/^@/, '')}`}</span>;
    case 'broadcast':
      return <span className="cm-at me">{BROADCAST_LABEL[inline.range]}</span>;
    case 'emoji':
      return <InlineEmoji name={inline.name} skinTone={inline.skinTone} />;
  }
}

export function ChatInlines({ content }: { readonly content: readonly ChatInline[] }) {
  return content.map((inline, index) => <Inline key={index} inline={inline} />);
}
