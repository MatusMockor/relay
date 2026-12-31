import type { RemoteChatMessage, RemoteChatReaction } from '@relay/engine';
import {
  type ChatExternalId,
  ChatExternalIdSchema,
  ChatReactionNameSchema,
} from '@relay/shared/domain';
import type { SlackFile, SlackMessage, SlackReaction } from '../api/slack-schemas';
import type { SlackDirectory } from '../directory/slack-directory';
import { toChatFile } from '../files/file-mapper';
import { httpUrlOrNull } from '../text/http-url';
import { messageBlocks } from '../text/message-blocks';
import { notifyingReferences } from '../text/message-references';
import { plainText } from '../text/plain-text';
import { isBroadcastReply, isSystemMessage, parentTsOf } from './message-kind';
import { isoOfTs, tsOrNull } from './slack-timestamp';

export interface MessageMapping {
  readonly externalId: ChatExternalId;
  readonly message: SlackMessage;
  readonly files: readonly SlackFile[];
  readonly directory: SlackDirectory;
}

interface Author {
  readonly authorId: ChatExternalId | null;
  readonly authorName: string | null;
  readonly authorAvatarUrl: string | null;
}

const externalIds = (ids: readonly string[]): ChatExternalId[] =>
  ids.filter((id) => ChatExternalIdSchema.safeParse(id).success);

const authorOf = (message: SlackMessage, directory: SlackDirectory): Author => {
  const id = ChatExternalIdSchema.safeParse(message.user);
  const authorId = id.success ? id.data : null;
  const member = authorId === null ? null : directory.profile(authorId);
  if (member !== null && !member.isBot) {
    return { authorId, authorName: member.displayName, authorAvatarUrl: member.avatarUrl };
  }
  const icons = message.bot_profile?.icons;
  return {
    authorId,
    authorName: message.username ?? message.bot_profile?.name ?? member?.displayName ?? null,
    authorAvatarUrl: member?.avatarUrl ?? httpUrlOrNull(icons?.image_72 ?? icons?.image_48),
  };
};

const reactionsOf = (reactions: readonly SlackReaction[]): RemoteChatReaction[] =>
  reactions
    .filter(({ name }) => ChatReactionNameSchema.safeParse(name).success)
    .map(({ name, count, users }) => ({ name, count, memberIds: externalIds(users) }));

export const toRemoteMessage = ({
  externalId,
  message,
  files,
  directory,
}: MessageMapping): RemoteChatMessage => {
  const blocks = messageBlocks(message, directory);
  const author = authorOf(message, directory);
  const editedTs = tsOrNull(message.edited?.ts);
  const latestReply = tsOrNull(message.latest_reply);
  const threadTs = parentTsOf(message);
  return {
    externalId,
    ts: message.ts,
    threadTs,
    threadIsOwn: threadTs !== null && message.parent_user_id === directory.selfMemberId,
    threadReadTs: threadTs === null ? tsOrNull(message.last_read) : null,
    ...author,
    sentAt: isoOfTs(message.ts),
    editedAt: editedTs === null ? null : isoOfTs(editedTs),
    text: plainText(blocks),
    blocks,
    reactions: reactionsOf(message.reactions ?? []),
    files: files.map(toChatFile),
    replyCount: message.reply_count ?? 0,
    latestReplyAt: latestReply === null ? null : isoOfTs(latestReply),
    isSystem: isSystemMessage(message),
    alsoInChannel: isBroadcastReply(message),
    mentionsSelf:
      author.authorId !== directory.selfMemberId &&
      directory.mentionsSelf(notifyingReferences(message)),
  };
};
