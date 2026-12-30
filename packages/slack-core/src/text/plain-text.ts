import {
  type ChatBlock,
  chatBlocksText,
  type ChatInline,
  chatInlinesText,
} from '@relay/shared/domain';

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
  chatInlinesText(inlines, plainInline);

export const plainText = (blocks: readonly ChatBlock[]): string =>
  chatBlocksText(blocks, plainInline);
