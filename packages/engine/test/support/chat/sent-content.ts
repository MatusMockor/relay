import { chatBlocksText, type ChatInline, chatTextParts } from '@relay/shared/domain';
import type { RemoteChatConversation, RemoteChatMember, RemoteChatMessage } from '../../../src';

interface KnownNames {
  readonly people: readonly RemoteChatMember[];
  readonly conversations: readonly RemoteChatConversation[];
}

const inlinesOf = (text: string, { people, conversations }: KnownNames): ChatInline[] =>
  chatTextParts(text).map((part): ChatInline => {
    switch (part.type) {
      case 'text':
        return { ...part, bold: false, italic: false, strike: false, code: false };
      case 'member': {
        const known = people.find(({ id }) => id === part.memberId);
        return { ...part, label: known?.displayName ?? part.memberId };
      }
      case 'conversation': {
        const known = conversations.find(({ externalId }) => externalId === part.externalId);
        return { ...part, label: known?.name ?? part.externalId };
      }
      case 'broadcast':
        return part;
    }
  });

const readable = (inline: ChatInline): string => {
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

export const sentContent = (
  text: string,
  names: KnownNames,
): Pick<RemoteChatMessage, 'text' | 'blocks'> => {
  const blocks: RemoteChatMessage['blocks'] = [
    { type: 'paragraph', content: inlinesOf(text, names) },
  ];
  return { text: chatBlocksText(blocks, readable), blocks };
};
