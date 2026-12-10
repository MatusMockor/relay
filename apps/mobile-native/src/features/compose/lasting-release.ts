import type { DraftContent, ThreadId } from '@relay/shared';
import { releasedDraft, releasedThread, type ThreadRelease } from './journal-thread-release';

export interface LastingRelease {
  readonly threadId: ThreadId;
  readonly gone: ReadonlySet<string> | 'thread';
}

export const lastingRelease = (
  { threadId, survivors }: ThreadRelease,
  before: ReadonlySet<string> | null,
): LastingRelease | null => {
  if (survivors === null) {
    return { threadId, gone: 'thread' };
  }
  if (before === null) {
    return null;
  }
  return { threadId, gone: new Set([...before].filter((id) => !survivors.has(id))) };
};

export const lastingDraft = <T extends DraftContent>(
  draft: T,
  { threadId, gone }: LastingRelease,
): T => {
  if (gone === 'thread') {
    return releasedDraft(draft, { threadId, survivors: null });
  }
  if (draft.inReplyToMessageId === null || !gone.has(draft.inReplyToMessageId)) {
    return draft;
  }
  return releasedDraft(draft, { threadId, survivors: new Set() });
};

export const lastingThread = <T extends { readonly threadId: ThreadId } | null>(
  thread: T,
  { threadId, gone }: LastingRelease,
): T | null => (gone === 'thread' ? releasedThread(thread, { threadId, survivors: null }) : thread);
