import type { DraftContent, ThreadId } from '@relay/shared';
import type { JournaledSend } from './journaled-send';

export interface ThreadRelease {
  readonly threadId: ThreadId;
  readonly survivors: ReadonlySet<string> | null;
}

type ThreadRef = { readonly threadId: ThreadId } | null;

export const releasedDraft = <T extends DraftContent>(
  draft: T,
  { threadId, survivors }: ThreadRelease,
): T => {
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

export const releasedThread = <T extends ThreadRef>(
  thread: T,
  { threadId, survivors }: ThreadRelease,
): T | null => (survivors === null && thread?.threadId === threadId ? null : thread);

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
    thread: releasedThread(entry.thread, release),
  };
};

export const unrepliedEntry = (entry: JournaledSend, threadId: ThreadId): JournaledSend | null =>
  entry.replied?.threadId === threadId ? { ...entry, replied: null } : null;
