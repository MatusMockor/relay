import type { ChatBlock, ChatInline } from './chat-block';

export type ChatInlineText = (inline: ChatInline) => string;

export const chatInlinesText = (inlines: readonly ChatInline[], textOf: ChatInlineText): string =>
  inlines.map(textOf).join('');

const blockText = (block: ChatBlock, textOf: ChatInlineText): string => {
  switch (block.type) {
    case 'paragraph':
    case 'quote':
      return chatInlinesText(block.content, textOf);
    case 'code':
      return block.text;
    case 'list':
      return block.items
        .map((item, index) => {
          const marker = block.ordered ? `${index + 1}.` : '•';
          return `${marker} ${chatInlinesText(item, textOf)}`;
        })
        .join('\n');
    case 'image':
      return block.alt;
    case 'divider':
      return '';
  }
};

export const chatBlocksText = (blocks: readonly ChatBlock[], textOf: ChatInlineText): string =>
  blocks
    .map((block) => blockText(block, textOf))
    .filter((text) => text !== '')
    .join('\n');
