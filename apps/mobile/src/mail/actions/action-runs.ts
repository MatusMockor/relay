import type { MailClient } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import type { MailActionType } from './undo-action';

export interface ActionRun {
  readonly isLatest: () => boolean;
  readonly allowRepeat: () => void;
}

interface RunEntry {
  readonly type: MailActionType;
  blocksRepeat: boolean;
}

const runsByClient = new WeakMap<MailClient, Map<ThreadId, RunEntry>>();

const runsOf = (client: MailClient): Map<ThreadId, RunEntry> => {
  const existing = runsByClient.get(client);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Map<ThreadId, RunEntry>();
  runsByClient.set(client, created);
  return created;
};

export const startActionRun = (
  client: MailClient,
  threadId: ThreadId,
  type: MailActionType,
): ActionRun | null => {
  const runs = runsOf(client);
  const latest = runs.get(threadId);
  if (latest?.type === type && latest.blocksRepeat) {
    return null;
  }
  const entry: RunEntry = { type, blocksRepeat: true };
  runs.set(threadId, entry);
  return {
    isLatest: () => runs.get(threadId) === entry,
    allowRepeat: () => {
      entry.blocksRepeat = false;
    },
  };
};
