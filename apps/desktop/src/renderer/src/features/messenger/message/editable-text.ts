import {
  type ChatBlock,
  type ChatInline,
  type ChatMessage,
  chatMention,
  splitChatOutgoingText,
} from '@relay/shared';
import { skinToneOf, withSkinTone } from '../../emoji/skin-tone';

type TextInline = Extract<ChatInline, { type: 'text' }>;
type LinkInline = Extract<ChatInline, { type: 'link' }>;

const isLiteral = (text: string): boolean =>
  splitChatOutgoingText(text).every((part) => part.type === 'text');

const plainText = (inline: TextInline): string | null => {
  const styled = inline.bold || inline.italic || inline.strike || inline.code;
  return styled || !isLiteral(inline.text) ? null : inline.text;
};

const plainLink = ({ text, url }: LinkInline): string | null =>
  text === '' || text === url ? url : null;

const inlineText = (inline: ChatInline): string | null => {
  if (inline.type === 'text') {
    return plainText(inline);
  }
  if (inline.type === 'link') {
    return plainLink(inline);
  }
  if (inline.type === 'member') {
    return chatMention(inline.memberId);
  }
  if (inline.type === 'emoji') {
    return `:${withSkinTone(inline.name, skinToneOf(inline.skinTone))}:`;
  }
  return null;
};

const joined = (parts: readonly (string | null)[], separator: string): string | null =>
  parts.every((part) => part !== null) ? parts.join(separator) : null;

const blockText = (block: ChatBlock): string | null =>
  block.type === 'paragraph' ? joined(block.content.map(inlineText), '') : null;

export const editableText = ({ blocks }: Pick<ChatMessage, 'blocks'>): string | null =>
  blocks.length === 0 ? null : joined(blocks.map(blockText), '\n');
