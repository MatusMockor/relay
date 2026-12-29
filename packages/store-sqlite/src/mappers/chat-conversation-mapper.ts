import type { ChatConversationActivity, ChatConversationEntry } from '@relay/engine';
import {
  type ChatConversation,
  type ChatConversationLatest,
  ChatConversationSchema,
} from '@relay/shared/domain';
import type { ChatConversationRow, chatConversations } from '../schema';
import { toTimestamp } from './timestamp';

type EntryColumns = Pick<
  typeof chatConversations.$inferInsert,
  'id' | 'connectionId' | 'kind' | 'name' | 'topic' | 'memberId' | 'muted' | 'archived'
>;
type LatestColumns = Pick<
  ChatConversationRow,
  'latestTs' | 'latestSentAt' | 'latestSentAtTs' | 'latestAuthorName' | 'latestText'
>;
type ActivityColumns = Partial<
  LatestColumns & Pick<ChatConversationRow, 'lastReadTs' | 'unreadCount' | 'mentionCount'>
>;

const NO_LATEST: LatestColumns = {
  latestTs: null,
  latestSentAt: null,
  latestSentAtTs: null,
  latestAuthorName: null,
  latestText: null,
};

const toLatest = (row: ChatConversationRow): unknown => {
  if (row.latestTs === null) {
    return null;
  }
  return {
    authorName: row.latestAuthorName,
    text: row.latestText,
    ts: row.latestTs,
    sentAt: row.latestSentAt,
  };
};

const toLatestColumns = (
  latest: ChatConversationLatest | null | undefined,
): Partial<LatestColumns> => {
  if (latest === undefined) {
    return {};
  }
  if (latest === null) {
    return NO_LATEST;
  }
  return {
    latestTs: latest.ts,
    latestSentAt: latest.sentAt,
    latestSentAtTs: toTimestamp(latest.sentAt),
    latestAuthorName: latest.authorName,
    latestText: latest.text,
  };
};

export const toChatConversation = (row: ChatConversationRow): ChatConversation =>
  ChatConversationSchema.parse({ ...row, latest: toLatest(row) });

export const toChatConversationEntryColumns = (entry: ChatConversationEntry): EntryColumns => ({
  id: entry.id,
  connectionId: entry.connectionId,
  kind: entry.kind,
  name: entry.name,
  topic: entry.topic,
  memberId: entry.memberId,
  muted: entry.muted,
  archived: entry.archived,
});

export const toChatActivityColumns = (activity: ChatConversationActivity): ActivityColumns => ({
  ...(activity.lastReadTs === undefined ? {} : { lastReadTs: activity.lastReadTs }),
  ...(activity.unreadCount === undefined ? {} : { unreadCount: activity.unreadCount }),
  ...(activity.mentionCount === undefined ? {} : { mentionCount: activity.mentionCount }),
  ...toLatestColumns(activity.latest),
});
