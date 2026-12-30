import {
  type ChatBlock,
  chatConversationId,
  type ChatExternalId,
  type ChatInline,
  type ChatMessage,
  chatMessageId,
} from '@relay/shared/domain';
import type {
  ChatConnectionRecord,
  ChatMessageRecord,
  RemoteChatMessage,
} from '../../../model/chat';
import type { ChatMembersById } from './chat-member-directory';

const UNKNOWN_AUTHOR = 'Neznámy používateľ';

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

const unlabelledMember = (inline: ChatInline): ChatExternalId[] =>
  inline.type === 'member' && (inline.label === '' || inline.label === inline.memberId)
    ? [inline.memberId]
    : [];

const unlabelledIn = (message: RemoteChatMessage): ChatExternalId[] =>
  message.blocks.flatMap(inlinesOf).flatMap(unlabelledMember);

export const memberIdsToResolve = (message: RemoteChatMessage): ChatExternalId[] => {
  const author = message.authorName === null && message.authorId !== null ? [message.authorId] : [];
  return [...author, ...unlabelledIn(message)];
};

const labelInline =
  (members: ChatMembersById) =>
  (inline: ChatInline): ChatInline => {
    const [memberId] = unlabelledMember(inline);
    const label = memberId === undefined ? undefined : members.get(memberId)?.displayName;
    if (inline.type !== 'member' || label === undefined) {
      return inline;
    }
    return { ...inline, label };
  };

const labelBlock = (block: ChatBlock, members: ChatMembersById): ChatBlock => {
  const label = labelInline(members);
  switch (block.type) {
    case 'paragraph':
    case 'quote':
      return { ...block, content: block.content.map(label) };
    case 'list':
      return { ...block, items: block.items.map((item) => item.map(label)) };
    case 'code':
    case 'image':
    case 'divider':
      return block;
  }
};

const labelText = (message: RemoteChatMessage, members: ChatMembersById): string =>
  unlabelledIn(message).reduce((text, id) => {
    const name = members.get(id)?.displayName;
    return name === undefined ? text : text.replaceAll(`@${id}`, () => `@${name}`);
  }, message.text);

export const toChatMessageRecord = (
  connection: Pick<ChatConnectionRecord, 'id' | 'selfMemberId'>,
  remote: RemoteChatMessage,
  members: ChatMembersById,
): ChatMessageRecord => {
  const {
    externalId,
    authorName,
    authorAvatarUrl,
    reactions,
    threadIsOwn: _threadIsOwn,
    threadReadTs: _threadReadTs,
    ...rest
  } = remote;
  const conversationId = chatConversationId(connection.id, externalId);
  const author = remote.authorId === null ? undefined : members.get(remote.authorId);
  return {
    ...rest,
    id: chatMessageId(conversationId, remote.ts),
    conversationId,
    authorName: authorName ?? author?.displayName ?? UNKNOWN_AUTHOR,
    authorAvatarUrl: authorAvatarUrl ?? author?.avatarUrl ?? null,
    text: labelText(remote, members),
    blocks: remote.blocks.map((block) => labelBlock(block, members)),
    reactions: reactions.map((reaction) => ({
      ...reaction,
      mine: reaction.memberIds.includes(connection.selfMemberId),
    })),
    isOwn: remote.authorId === connection.selfMemberId,
    awaitsOwner: false,
  };
};

export const toChatMessage = ({
  mentionsSelf: _mentionsSelf,
  awaitsOwner: _awaitsOwner,
  ...message
}: ChatMessageRecord): ChatMessage => message;
