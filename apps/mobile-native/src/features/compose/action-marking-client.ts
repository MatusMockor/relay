import { type MailClient, UserFacingError } from '@relay/client';
import type { ThreadAction, ThreadId } from '@relay/shared';
import type { ProblemLog } from '../../platform/background-time';
import { messageIdsBefore, releaseDeletedThread } from './deleted-thread-release';
import type { FollowUps } from './follow-ups';
import type { ReleasedThreads } from './released-threads';
import type { SendJournal } from './send-journal';
import { ACTION_MARK_FAILED } from './send-texts';

export interface ActionMarks {
  readonly journal: SendJournal;
  readonly followUps: FollowUps;
  readonly releases: ReleasedThreads;
  readonly log: ProblemLog;
}

const markActed = (
  client: MailClient,
  marks: ActionMarks,
  threadId: ThreadId,
  action: ThreadAction,
): Promise<void> =>
  marks.journal
    .markActed(threadId, marks.followUps.ownArchives(client, threadId, action))
    .catch((error: unknown) => {
      marks.log(`A mail action on ${threadId} could not be journaled: ${String(error)}`);
      return Promise.reject(new UserFacingError(ACTION_MARK_FAILED));
    });

export const actionMarkingClient = (inner: MailClient, marks: ActionMarks): MailClient => {
  const client: MailClient = {
    ...inner,
    applyThreadAction: async (threadId, action) => {
      await markActed(client, marks, threadId, action);
      return inner.applyThreadAction(threadId, action);
    },
    deleteThreadForever: async (threadId) => {
      const before = await messageIdsBefore(inner, threadId);
      const deletion = await inner.deleteThreadForever(threadId);
      await releaseDeletedThread(inner, marks, threadId, before);
      return deletion;
    },
  };
  return client;
};
