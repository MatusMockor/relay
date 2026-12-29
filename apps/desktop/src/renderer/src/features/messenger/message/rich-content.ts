import type { ChatBlock, ChatInline } from '@relay/shared';

const isPlainInline = (inline: ChatInline): boolean => {
  if (inline.type === 'emoji') {
    return true;
  }
  if (inline.type === 'link') {
    return inline.text === '' || inline.text === inline.url;
  }
  if (inline.type !== 'text') {
    return false;
  }
  return !inline.bold && !inline.italic && !inline.strike && !inline.code;
};

export const hasRichContent = (blocks: readonly ChatBlock[]): boolean =>
  blocks.some((block) => block.type !== 'paragraph' || !block.content.every(isPlainInline));
