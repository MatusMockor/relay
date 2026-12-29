import type { ChatBlock, ChatInline, ChatMessage, ChatReference } from '@relay/shared';
import { skinToneOf, withSkinTone } from '../../emoji/skin-tone';
import { joinMentionTexts, type MentionText, plainMentionText } from '../mentions/mention-text';

type TextInline = Extract<ChatInline, { type: 'text' }>;
type LinkInline = Extract<ChatInline, { type: 'link' }>;
type MemberName = (memberId: string) => string | null;

const NO_NAMES: MemberName = () => null;

const plainText = (inline: TextInline): MentionText | null => {
  const styled = inline.bold || inline.italic || inline.strike || inline.code;
  return styled ? null : plainMentionText(inline.text);
};

const plainLink = ({ text, url }: LinkInline): MentionText | null =>
  text === '' || text === url ? plainMentionText(url) : null;

const mentionOf = (text: string, reference: ChatReference): MentionText => ({
  text,
  mentions: [{ start: 0, end: text.length, reference }],
});

const inlineText = (inline: ChatInline, memberName: MemberName): MentionText | null => {
  switch (inline.type) {
    case 'text':
      return plainText(inline);
    case 'link':
      return plainLink(inline);
    case 'member': {
      const { memberId, label } = inline;
      const name = (memberName(memberId) ?? label).replace(/^@/, '');
      return mentionOf(`@${name}`, { type: 'member', memberId });
    }
    case 'conversation': {
      const { externalId, label } = inline;
      return mentionOf(`#${label.replace(/^#/, '')}`, { type: 'conversation', externalId });
    }
    case 'broadcast':
      return mentionOf(`@${inline.range}`, { type: 'broadcast', range: inline.range });
    case 'emoji':
      return plainMentionText(`:${withSkinTone(inline.name, skinToneOf(inline.skinTone))}:`);
    case 'group':
      return null;
  }
};

const joined = (parts: readonly (MentionText | null)[], separator: string): MentionText | null =>
  parts.every((part) => part !== null) ? joinMentionTexts(parts, separator) : null;

const blockText = (block: ChatBlock, memberName: MemberName): MentionText | null =>
  block.type === 'paragraph'
    ? joined(
        block.content.map((inline) => inlineText(inline, memberName)),
        '',
      )
    : null;

export const editableText = (
  { blocks }: Pick<ChatMessage, 'blocks'>,
  memberName: MemberName = NO_NAMES,
): MentionText | null =>
  blocks.length === 0
    ? null
    : joined(
        blocks.map((block) => blockText(block, memberName)),
        '\n',
      );
