import type { RemoteChatConversation } from '@relay/engine';
import {
  type ChatConversationKind,
  ChatExternalIdSchema,
  ChatTsSchema,
} from '@relay/shared/domain';
import type { SlackConversation } from '../api/slack-schemas';
import { decodeText } from '../text/slack-entities';
import type { SlackDirectory } from './slack-directory';

const GROUP_NAME = /^mpdm-(.+)-\d+$/;

const kindOf = (conversation: SlackConversation): ChatConversationKind => {
  if (conversation.is_im === true) {
    return 'direct';
  }
  if (conversation.is_mpim === true) {
    return 'group';
  }
  if (conversation.is_private === true || conversation.is_group === true) {
    return 'privateChannel';
  }
  return 'channel';
};

const groupName = (name: string, directory: SlackDirectory): string => {
  const handles = GROUP_NAME.exec(name)?.[1]?.split('--') ?? [];
  const selfHandle = directory.profile(directory.selfMemberId)?.handle;
  const others = handles
    .filter((handle) => handle !== selfHandle)
    .map((handle) => directory.memberByHandle(handle)?.displayName ?? handle);
  return others.length === 0 ? name : others.join(', ');
};

const nameOf = (
  conversation: SlackConversation,
  kind: ChatConversationKind,
  directory: SlackDirectory,
): string => {
  const name = conversation.name ?? '';
  if (kind === 'direct') {
    const partner = conversation.user ?? '';
    return directory.member(partner) ?? (partner === '' ? conversation.id : partner);
  }
  if (kind === 'group') {
    return groupName(name, directory);
  }
  return name === '' ? conversation.id : name;
};

export const isJoined = (conversation: SlackConversation): boolean => {
  if (kindOf(conversation) === 'channel') {
    return conversation.is_member === true;
  }
  return conversation.is_member !== false;
};

export const toRemoteConversation = (
  conversation: SlackConversation,
  muted: boolean,
  directory: SlackDirectory,
): RemoteChatConversation => {
  const kind = kindOf(conversation);
  const topic = decodeText(conversation.topic?.value?.trim() ?? '');
  const partner = ChatExternalIdSchema.safeParse(conversation.user);
  const lastRead = ChatTsSchema.safeParse(conversation.last_read);
  return {
    externalId: conversation.id,
    kind,
    name: nameOf(conversation, kind, directory),
    topic: topic === '' ? null : topic,
    memberId: kind === 'direct' && partner.success ? partner.data : null,
    muted,
    archived: conversation.is_archived === true,
    lastReadTs: lastRead.success ? lastRead.data : null,
  };
};
