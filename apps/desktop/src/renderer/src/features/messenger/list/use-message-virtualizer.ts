import type { ConversationEntry } from '../entries/conversation-entries';
import { type FeedView, type LastFeedMessage, useFeedVirtualizer } from './use-feed-virtualizer';

const LINE_ESTIMATE = 36;
const MESSAGE_ESTIMATE = 66;
const GROUPED_ESTIMATE = 30;

const estimateOf = (entry: ConversationEntry | undefined): number => {
  if (entry?.kind !== 'message') {
    return LINE_ESTIMATE;
  }
  return entry.grouped ? GROUPED_ESTIMATE : MESSAGE_ESTIMATE;
};

const lastMessageOf = (entries: readonly ConversationEntry[]): LastFeedMessage | null => {
  const last = entries.at(-1);
  return last?.kind === 'message' ? last.message : null;
};

export const useMessageVirtualizer = (
  entries: readonly ConversationEntry[],
  pinned: readonly (string | null)[],
  opensOnTarget: boolean,
): FeedView =>
  useFeedVirtualizer({
    rows: entries,
    estimate: estimateOf,
    pinned,
    opensOnTarget,
    openAt: entries.findIndex((entry) => entry.kind === 'unread'),
    last: lastMessageOf(entries),
  });
