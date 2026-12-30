import { type ChatBlock, type ChatInline, type ChatTextPart, chatTextParts } from '@relay/shared';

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

const inlinesOf = (part: ChatTextPart, nameOf: (id: string) => string): ChatInline[] => {
  switch (part.type) {
    case 'text':
      return withEmoji(part.text);
    case 'member':
      return [{ ...part, label: nameOf(part.memberId) }];
    case 'conversation':
      return [{ ...part, label: nameOf(part.externalId) }];
    case 'broadcast':
      return [part];
  }
};

const plainOf = (part: ChatTextPart, nameOf: (id: string) => string): string => {
  switch (part.type) {
    case 'text':
      return part.text;
    case 'member':
      return `@${nameOf(part.memberId)}`;
    case 'conversation':
      return `#${nameOf(part.externalId)}`;
    case 'broadcast':
      return `@${part.range}`;
  }
};

export const demoBlocks = (text: string, nameOf: (id: string) => string): ChatBlock[] =>
  text.split('\n').map((line) => ({
    type: 'paragraph',
    content: chatTextParts(line).flatMap((part) => inlinesOf(part, nameOf)),
  }));

export const demoPlainText = (text: string, nameOf: (id: string) => string): string =>
  chatTextParts(text)
    .map((part) => plainOf(part, nameOf))
    .join('');
