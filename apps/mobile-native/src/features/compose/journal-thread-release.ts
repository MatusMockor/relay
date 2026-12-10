import type { ThreadId } from '@relay/shared';
import type { JournaledSend } from './journaled-send';

export interface ThreadRelease {
  readonly threadId: ThreadId;
  readonly survivors: ReadonlySet<string> | null;
}

type Draft = JournaledSend['draft'];

const releasedDraft = (draft: Draft, { threadId, survivors }: ThreadRelease): Draft => {
  if (draft.inReplyToThreadId !== threadId) {
    return draft;
  }
  if (survivors === null) {
    return { ...draft, inReplyToThreadId: null, inReplyToMessageId: null };
  }
  if (draft.inReplyToMessageId === null || survivors.has(draft.inReplyToMessageId)) {
    return draft;
  }
  return { ...draft, inReplyToMessageId: null };
};

const threadOf = (entry: JournaledSend, { threadId, survivors }: ThreadRelease) =>
  survivors === null && entry.thread?.threadId === threadId ? null : entry.thread;

export const releasedEntry = (
  entry: JournaledSend,
  release: ThreadRelease,
): JournaledSend | null => {
  const replied = entry.replied?.threadId === release.threadId;
  if (!replied && entry.draft.inReplyToThreadId !== release.threadId) {
    return null;
  }
  return {
    ...entry,
    replied: replied ? null : entry.replied,
    draft: releasedDraft(entry.draft, release),
    thread: threadOf(entry, release),
  };
};
