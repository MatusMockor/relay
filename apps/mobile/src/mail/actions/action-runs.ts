import type { MailClient } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import { isCompletionBusy } from '../../state/completion-store';
import type { MailActionType } from './undo-action';

export interface ActionRun {
  readonly isLatest: () => boolean;
  readonly allowRepeat: () => void;
  readonly track: (work: Promise<unknown>) => void;
}

interface RunEntry {
  readonly type: MailActionType;
  blocksRepeat: boolean;
  work: Promise<unknown> | null;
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

const trackWork = (entry: RunEntry, work: Promise<unknown>): void => {
  entry.work = work;
  void work.finally(() => {
    if (entry.work !== work) {
      return;
    }
    entry.work = null;
  });
};

export const startActionRun = (
  client: MailClient,
  threadId: ThreadId,
  type: MailActionType,
): ActionRun | null => {
  const runs = runsOf(client);
  const latest = runs.get(threadId);
  if (isCompletionBusy(threadId) || (latest?.type === type && latest.blocksRepeat)) {
    return null;
  }
  const entry: RunEntry = { type, blocksRepeat: true, work: null };
  runs.set(threadId, entry);
  return {
    isLatest: () => runs.get(threadId) === entry,
    allowRepeat: () => {
      entry.blocksRepeat = false;
    },
    track: (work) => {
      trackWork(entry, work);
    },
  };
};

export const runningActionOf = (client: MailClient, threadId: ThreadId): Promise<unknown> | null =>
  runsOf(client).get(threadId)?.work ?? null;
