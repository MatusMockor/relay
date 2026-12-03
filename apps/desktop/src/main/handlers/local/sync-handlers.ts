import type { HistoryProgressList, SyncTrigger } from '@relay/local-runtime';
import type { OfflineStats } from '@relay/shared/domain';
import type { IpcInvokeHandlers } from '../../ipc/invoke-router';

export interface OfflineStatsSource {
  stats(): Promise<OfflineStats>;
}

export const createSyncHandlers = (
  trigger: SyncTrigger,
  history: HistoryProgressList,
  offline: OfflineStatsSource,
): IpcInvokeHandlers => ({
  'local.sync.now': async ({ accountId }) => {
    await trigger.syncNow(accountId);
    return { ok: true };
  },
  'local.sync.history': () => history.list(),
  'local.sync.offline': () => offline.stats(),
});
