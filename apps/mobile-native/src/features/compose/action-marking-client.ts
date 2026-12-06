import type { MailClient } from '@relay/client';
import type { FollowUps } from './follow-ups';
import type { SendJournal } from './send-journal';

export interface ActionMarks {
  readonly journal: SendJournal;
  readonly followUps: FollowUps;
}

export const actionMarkingClient = (inner: MailClient, marks: ActionMarks): MailClient => {
  const client: MailClient = {
    ...inner,
    applyThreadAction: async (threadId, action) => {
      await marks.journal.markActed(
        threadId,
        marks.followUps.ownArchives(client, threadId, action),
      );
      return inner.applyThreadAction(threadId, action);
    },
  };
  return client;
};
