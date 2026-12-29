import {
  type ChatBlock,
  type ChatInline,
  type ChatOutgoingPart,
  splitChatOutgoingText,
} from '@relay/shared';

type TextStyle = Partial<Pick<Extract<ChatInline, { type: 'text' }>, 'bold' | 'italic' | 'code'>>;

const EMOJI = /:([a-z0-9_+-]+):/g;

export const demoText = (text: string, style: TextStyle = {}): ChatInline => ({
  type: 'text',
  text,
  bold: false,
  italic: false,
  strike: false,
  code: false,
  ...style,
});

const withEmoji = (text: string): ChatInline[] => {
  const inlines: ChatInline[] = [];
  let position = 0;
  for (const match of text.matchAll(EMOJI)) {
    const before = text.slice(position, match.index);
    inlines.push(...(before === '' ? [] : [demoText(before)]), {
      type: 'emoji',
      name: match[1] ?? '',
      skinTone: null,
    });
    position = match.index + match[0].length;
  }
  const rest = text.slice(position);
  return rest === '' ? inlines : [...inlines, demoText(rest)];
};

const inlineOf = (part: ChatOutgoingPart, nameOf: (id: string) => string): ChatInline[] =>
  part.type === 'member'
    ? [{ type: 'member', memberId: part.memberId, label: nameOf(part.memberId) }]
    : withEmoji(part.text);

export const demoBlocks = (text: string, nameOf: (id: string) => string): ChatBlock[] =>
  text.split('\n').map((line) => ({
    type: 'paragraph',
    content: splitChatOutgoingText(line).flatMap((part) => inlineOf(part, nameOf)),
  }));

export const demoPlainText = (text: string, nameOf: (id: string) => string): string =>
  splitChatOutgoingText(text)
    .map((part) => (part.type === 'member' ? `@${nameOf(part.memberId)}` : part.text))
    .join('');
