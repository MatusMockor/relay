import type { SyncProgress } from '@relay/client/react';
import type { MailAccount, SyncStage } from '@relay/shared';

export interface SyncCounts {
  readonly processed: number;
  readonly total: number;
}

export interface FirstSync {
  readonly counts: SyncCounts | null;
}

const MESSAGE_STAGES: ReadonlySet<SyncStage> = new Set(['inbox', 'backlog', 'folders']);

const isRunning = (account: MailAccount, progress: SyncProgress | null): boolean =>
  account.status === 'syncing' || (progress !== null && progress.phase !== 'idle');

const isInitial = (account: MailAccount, progress: SyncProgress | null): boolean =>
  progress?.stage !== undefined || account.lastSyncedAt === null;

const countsOf = (progress: SyncProgress | null): SyncCounts | null => {
  if (progress?.stage === undefined || !MESSAGE_STAGES.has(progress.stage)) {
    return null;
  }
  if (progress.total === null || progress.total === 0) {
    return null;
  }
  return { processed: Math.min(progress.processed, progress.total), total: progress.total };
};

export const firstSyncOf = (
  accounts: readonly MailAccount[],
  progresses: readonly (SyncProgress | null)[],
): FirstSync | null => {
  const syncing = accounts
    .map((account, index) => ({ account, progress: progresses[index] ?? null }))
    .filter(({ account, progress }) => isRunning(account, progress))
    .filter(({ account, progress }) => isInitial(account, progress));
  const counted = syncing.find(({ progress }) => countsOf(progress) !== null);
  const chosen = counted ?? syncing[0];
  if (chosen === undefined) {
    return null;
  }
  return { counts: countsOf(chosen.progress) };
};
