import type { HistoryProgressList, SyncTrigger } from '../sync/sync-trigger';
import type { OfflineStats } from '@relay/shared/domain';
import type { IpcInvokeHandlers } from '../ipc/invoke-router';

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
  'local.sync.folder': async (request) => {
    await trigger.refreshFolder(request);
    return { ok: true };
  },
  'local.sync.history': () => history.list(),
  'local.sync.offline': () => offline.stats(),
});
