import type { ChatBlock, ChatExternalId, ChatInline, ChatMessage } from '@relay/shared';

const inlinesOf = (block: ChatBlock): readonly ChatInline[] => {
  switch (block.type) {
    case 'paragraph':
    case 'quote':
      return block.content;
    case 'list':
      return block.items.flat();
    case 'code':
    case 'image':
    case 'divider':
      return [];
  }
};

const addresses = (inline: ChatInline, memberId: ChatExternalId): boolean =>
  inline.type === 'broadcast' || (inline.type === 'member' && inline.memberId === memberId);

export const mentionsSelf = (
  { blocks, isOwn, isSystem }: Pick<ChatMessage, 'blocks' | 'isOwn' | 'isSystem'>,
  selfMemberId: ChatExternalId,
): boolean =>
  !isOwn &&
  !isSystem &&
  blocks.some((block) => inlinesOf(block).some((inline) => addresses(inline, selfMemberId)));
