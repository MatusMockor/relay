import type { ChatInline } from './chat-block';
import { chatBlocksText } from './chat-block-text';
import { type ChatReference, chatReferenceToken, chatTextParts } from './chat-mention';
import type { ChatMessage } from './chat-message';

const FORMATTING = /[*_~`]/g;
const WHITESPACE = /\s+/g;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;
const REFERENCE = /\uE000<([^>]*)>\uE001/g;
const REFERENCE_OR_ITS_TEXT = '(?:\uE000<$1>\uE001|<$1>|$1)';

const normalized = (text: string): string =>
  text.replace(FORMATTING, '').replace(WHITESPACE, ' ').trim();

const marked = (reference: ChatReference): string => `\uE000${chatReferenceToken(reference)}\uE001`;

const inlineText = (inline: ChatInline): string => {
  switch (inline.type) {
    case 'text':
    case 'link':
      return inline.text;
    case 'member':
    case 'conversation':
    case 'broadcast':
      return marked(inline);
    case 'group':
      return `@${inline.label}`;
    case 'emoji':
      return inline.skinTone === null
        ? `:${inline.name}:`
        : `:${inline.name}::skin-tone-${inline.skinTone}:`;
  }
};

const deliveredPattern = (text: string): RegExp => {
  const expected = chatTextParts(text)
    .map((part) => (part.type === 'text' ? part.text : marked(part)))
    .join('');
  const pattern = normalized(expected)
    .replace(SPECIAL, '\\$&')
    .replace(REFERENCE, REFERENCE_OR_ITS_TEXT);
  return new RegExp(`^${pattern}$`, 'u');
};

export const deliveredChatText = (
  text: string,
): ((message: Pick<ChatMessage, 'blocks'>) => boolean) => {
  const pattern = deliveredPattern(text);
  return ({ blocks }) => pattern.test(normalized(chatBlocksText(blocks, inlineText)));
};
