import type { ThreadId } from '@relay/shared';
import type { MailClient } from '../data/MailClient';
import type { MailActionType } from './undo-action';

export type ActionRunType = MailActionType | 'deleteForever';

export interface ActionRun {
  readonly isLatest: () => boolean;
  readonly allowRepeat: () => void;
  readonly track: (work: Promise<unknown>) => void;
}

interface RunEntry {
  readonly type: ActionRunType;
  blocksRepeat: boolean;
  work: Promise<unknown> | null;
}

type ByThread<T> = WeakMap<MailClient, Map<ThreadId, T>>;

const runsByClient: ByThread<RunEntry> = new WeakMap();
const startsByClient: ByThread<number> = new WeakMap();

const mapOf = <T>(store: ByThread<T>, client: MailClient): Map<ThreadId, T> => {
  const existing = store.get(client);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Map<ThreadId, T>();
  store.set(client, created);
  return created;
};

const runsOf = (client: MailClient): Map<ThreadId, RunEntry> => mapOf(runsByClient, client);

export const actionStartsOf = (client: MailClient, threadId: ThreadId): number =>
  mapOf(startsByClient, client).get(threadId) ?? 0;

const countStart = (client: MailClient, threadId: ThreadId): void => {
  mapOf(startsByClient, client).set(threadId, actionStartsOf(client, threadId) + 1);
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
  type: ActionRunType,
  busy: (threadId: ThreadId) => boolean,
): ActionRun | null => {
  const runs = runsOf(client);
  const latest = runs.get(threadId);
  if (busy(threadId) || (latest?.type === type && latest.blocksRepeat)) {
    return null;
  }
  const entry: RunEntry = { type, blocksRepeat: true, work: null };
  runs.set(threadId, entry);
  countStart(client, threadId);
  return {
    isLatest: () => runs.get(threadId) === entry,
    allowRepeat: () => {
      entry.blocksRepeat = false;
    },
    track: (work) => {
      countStart(client, threadId);
      trackWork(entry, work);
    },
  };
};

export const runningActionOf = (client: MailClient, threadId: ThreadId): Promise<unknown> | null =>
  runsOf(client).get(threadId)?.work ?? null;
