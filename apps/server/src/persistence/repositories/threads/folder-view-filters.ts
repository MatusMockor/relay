import { type FolderView, HELD_THREAD_STATES } from '@relay/shared/domain';
import { notInArray, type SQL, sql } from 'drizzle-orm';
import {
  drafts,
  messages,
  scheduledSends,
  splits,
  tasks,
  threadSplits,
  threads,
} from '../../schema';
import { placedInRole } from '../messages/placement-conditions';

export const notHeld = notInArray(threads.state, [...HELD_THREAD_STATES]);

const outsideExclusiveSplits = sql`not exists(
  select 1 from ${threadSplits}
  join ${splits} on ${splits.id} = ${threadSplits.splitId}
  where ${threadSplits.threadId} = ${threads.id} and ${splits.exclusive}
)`;

export const hasOpenTask = sql`exists(
  select 1 from ${tasks}
  where ${tasks.threadId} = ${threads.id} and ${tasks.state} <> 'done'
)`;

const hasSentMessage = sql`exists(
  select 1 from ${messages}
  where ${messages.threadId} = ${threads.id} and ${placedInRole('sent')}
)`;

const hasDraft = sql`exists(
  select 1 from ${drafts} where ${drafts.inReplyToThreadId} = ${threads.id}
)`;

const hasActiveScheduledSend = sql`exists(
  select 1 from ${scheduledSends}
  join ${drafts} on ${drafts.id} = ${scheduledSends.draftId}
  where ${drafts.inReplyToThreadId} = ${threads.id} and ${scheduledSends.status} in ('pending', 'sending')
)`;

export interface FolderViewFilterInput {
  readonly view: FolderView;
  readonly splitSelected: boolean;
  readonly searching: boolean;
  readonly allSplits: boolean;
}

const inboxFilter = (input: FolderViewFilterInput): SQL => {
  if (input.splitSelected || input.searching || input.allSplits) {
    return sql`${threads.state} = 'inbox'`;
  }
  return sql`${threads.state} = 'inbox' and ${outsideExclusiveSplits}`;
};

const FOLDER_VIEW_FILTERS: Readonly<Record<FolderView, (input: FolderViewFilterInput) => SQL>> = {
  inbox: inboxFilter,
  done: () => sql`${threads.state} = 'done' and ${threads.markedDone}`,
  archive: () => sql`${threads.state} = 'done' and not ${threads.markedDone}`,
  trash: () => sql`${threads.state} = 'trash'`,
  spam: () => sql`${threads.state} = 'spam'`,
  reminders: () => sql`${threads.state} = 'reminder'`,
  tasks: () => sql`${notHeld} and ${hasOpenTask}`,
  sent: () => sql`${notHeld} and ${hasSentMessage}`,
  drafts: () => sql`${notHeld} and ${hasDraft}`,
  scheduled: () => sql`${notHeld} and ${hasActiveScheduledSend}`,
  mailbox: () => notHeld,
  label: () => notHeld,
};

export const folderViewFilter = (input: FolderViewFilterInput): SQL =>
  FOLDER_VIEW_FILTERS[input.view](input);
