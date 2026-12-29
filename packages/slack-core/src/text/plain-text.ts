import type { ChatBlock, ChatInline } from '@relay/shared/domain';

const plainInline = (inline: ChatInline): string => {
  switch (inline.type) {
    case 'text':
    case 'link':
      return inline.text;
    case 'member':
    case 'group':
      return `@${inline.label}`;
    case 'conversation':
      return `#${inline.label}`;
    case 'broadcast':
      return `@${inline.range}`;
    case 'emoji':
      return `:${inline.name}:`;
  }
};

export const plainInlines = (inlines: readonly ChatInline[]): string =>
  inlines.map(plainInline).join('');

const plainBlock = (block: ChatBlock): string => {
  switch (block.type) {
    case 'paragraph':
    case 'quote':
      return plainInlines(block.content);
    case 'code':
      return block.text;
    case 'list':
      return block.items
        .map((item, index) => `${block.ordered ? `${index + 1}.` : '•'} ${plainInlines(item)}`)
        .join('\n');
    case 'image':
      return block.alt;
    case 'divider':
      return '';
  }
};

export const plainText = (blocks: readonly ChatBlock[]): string =>
  blocks
    .map(plainBlock)
    .filter((text) => text !== '')
    .join('\n');
