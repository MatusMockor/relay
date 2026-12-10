import type { EngineDeps } from '../../engine-deps';
import { FolderThreadRefresher } from '../folders/folder-thread-refresh';
import type { AccountWriteSerializer } from '../shared/account-write-guard';
import type { EngineEvents } from '../shared/engine-events';
import type { MailProviderSessions } from '../shared/mail-provider-sessions';
import type { ExclusiveAccountRuns } from '../sync/account-run-queue';
import { ThreadDeletionService } from './thread-deletion-service';

export const createThreadDeletionService = (
  deps: EngineDeps,
  shared: {
    readonly events: EngineEvents;
    readonly sessions: MailProviderSessions;
    readonly runs: ExclusiveAccountRuns;
    readonly guard: AccountWriteSerializer;
  },
): ThreadDeletionService => {
  const { repositories, unitOfWork, clock } = deps;
  return new ThreadDeletionService({
    repositories,
    unitOfWork,
    sessions: shared.sessions,
    runs: shared.runs,
    guard: shared.guard,
    refresher: new FolderThreadRefresher({
      mailboxes: repositories.mailboxes,
      pendingWork: repositories.pendingWork,
      unitOfWork,
      events: shared.events,
    }),
    clock,
  });
};
