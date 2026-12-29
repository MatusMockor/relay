import type { RemoteChatSearchHit } from '@relay/engine';
import { ChatExternalIdSchema } from '@relay/shared/domain';
import type { z } from 'zod';
import { SlackSearchMatchSchema } from '../api/slack-schemas';
import type { SlackDirectory } from '../directory/slack-directory';
import { parseUrl } from '../network-policy';
import { httpUrlOrNull } from '../text/http-url';
import { messageBlocks } from '../text/message-blocks';
import { plainText } from '../text/plain-text';
import { parentTsOf } from './message-kind';
import { isoOfTs } from './slack-timestamp';

type SlackSearchMatch = z.output<typeof SlackSearchMatchSchema>;

export const readSearchMatches = (raw: readonly unknown[]): SlackSearchMatch[] =>
  raw.flatMap((item) => {
    const parsed = SlackSearchMatchSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

const threadTsOf = (match: SlackSearchMatch, permalink: string | null) => {
  const threadTs = parseUrl(permalink ?? '')?.searchParams.get('thread_ts');
  return parentTsOf({ ts: match.ts, thread_ts: threadTs });
};

export const toSearchHit = (
  match: SlackSearchMatch,
  directory: SlackDirectory,
): RemoteChatSearchHit => {
  const { channel, ts } = match;
  const author = ChatExternalIdSchema.safeParse(match.user);
  const authorId = author.success ? author.data : null;
  const permalink = httpUrlOrNull(match.permalink);
  const channelName = channel.name ?? channel.id;
  return {
    externalId: channel.id,
    conversationName:
      directory.conversation(channel.id) ?? directory.member(channelName) ?? channelName,
    ts,
    threadTs: threadTsOf(match, permalink),
    authorId,
    authorName: directory.member(authorId ?? '') ?? match.username ?? '',
    sentAt: isoOfTs(ts),
    text: plainText(messageBlocks({ ...match, attachments: null }, directory)),
    permalink,
  };
};
