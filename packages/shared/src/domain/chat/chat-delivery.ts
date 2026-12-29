import type { ChatInline } from './chat-block';
import { chatBlocksText } from './chat-block-text';
import { type ChatReference, chatReferenceToken, chatTextParts } from './chat-mention';
import type { ChatMessage } from './chat-message';

const REFERENCE_OR_FORMATTING = /(\uE000[^\uE001\uE002]*[\uE001\uE002])|[*_~`]/g;
const WHITESPACE = /\s+/g;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;
const CODE = /`[^`\n]+`/g;
const REFERENCE = /\uE000<([^>]*)>([\uE001\uE002])/g;
const REFERENCE_END = '\uE001';
const CODE_REFERENCE_END = '\uE002';

const withoutFormatting = (text: string): string =>
  text.replace(REFERENCE_OR_FORMATTING, (_match, reference: string | undefined) => reference ?? '');

const normalized = (text: string): string =>
  withoutFormatting(text).replace(WHITESPACE, ' ').trim();

const marked = (reference: ChatReference): string =>
  `\uE000${chatReferenceToken(reference)}${REFERENCE_END}`;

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

const withCodeReferences = (text: string): string =>
  text.replace(CODE, (code) => code.replaceAll(REFERENCE_END, CODE_REFERENCE_END));

const referencePattern = (_match: string, body: string, end: string): string => {
  const text = withoutFormatting(body);
  const forms = [`\uE000<${body}>${REFERENCE_END}`, `<${text}>`];
  return `(?:${[...forms, ...(end === CODE_REFERENCE_END ? [text] : [])].join('|')})`;
};

const deliveredPattern = (text: string): RegExp => {
  const expected = chatTextParts(text)
    .map((part) => (part.type === 'text' ? part.text : marked(part)))
    .join('');
  const pattern = normalized(withCodeReferences(expected))
    .replace(SPECIAL, '\\$&')
    .replace(REFERENCE, referencePattern);
  return new RegExp(`^${pattern}$`, 'u');
};

export const deliveredChatText = (
  text: string,
): ((message: Pick<ChatMessage, 'blocks'>) => boolean) => {
  const pattern = deliveredPattern(text);
  return ({ blocks }) => pattern.test(normalized(chatBlocksText(blocks, inlineText)));
};
