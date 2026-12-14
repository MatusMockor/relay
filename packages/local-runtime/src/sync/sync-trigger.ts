import { ProviderError } from '@relay/engine';
import type { AccountId, FolderRefreshRequest, HistoryProgress } from '@relay/shared/domain';

export interface SyncTrigger {
  syncNow(accountId?: AccountId): Promise<void>;
  refreshFolder(request: FolderRefreshRequest): Promise<void>;
}

export interface HistoryProgressList {
  list(): Promise<HistoryProgress[]>;
}

export interface SyncOutcome {
  readonly ok: boolean;
  readonly error: string | null;
}

export const assertSynced = (reports: readonly SyncOutcome[]): void => {
  const failed = reports.find((report) => !report.ok);
  if (failed === undefined) {
    return;
  }
  throw new ProviderError(failed.error ?? 'Synchronizácia zlyhala');
};
