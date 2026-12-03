import type { EngineServices } from '@relay/engine';
import type { UserId } from '@relay/shared/domain';
import type { RealtimeEvent } from '@relay/shared/realtime';
import type { EventHub } from '../events/event-hub';
import type { IpcInvokeHandlers } from '../ipc/invoke-router';
import type { IpcStreamHandlers } from '../ipc/stream-router';
import type { HistoryProgressList, SyncTrigger } from '../sync/sync-trigger';
import { createAccountHandlers } from './account-handlers';
import { createAiJobHandlers } from './ai-job-handlers';
import { createAttachmentHandlers } from './attachment-handlers';
import { createAutomationHistoryHandlers } from './automation-history-handlers';
import { createCalendarHandlers } from './calendar-handlers';
import { createComposeHandlers } from './compose-handlers';
import { createDraftAttachmentHandlers } from './draft-attachment-handlers';
import { createEventStreamHandlers } from './event-stream-handlers';
import { createFailedInvitationHandlers } from './failed-invitation-handlers';
import { createFolderHandlers } from './folder-handlers';
import { createGoogleCalendarHandlers } from './google-calendar-handlers';
import { createLabelHandlers } from './label-handlers';
import { mergeInvokeHandlers } from './merge-handlers';
import { createMessageHandlers } from './message-handlers';
import { createSearchHandlers } from './search-handlers';
import { createSettingsHandlers } from './settings-handlers';
import { createSyncHandlers } from './sync-handlers';
import { createTaskHandlers } from './task-handlers';
import { createTaskSystemHandlers } from './task-system-handlers';
import { createThreadHandlers } from './thread-handlers';

export interface LocalIpcDeps {
  readonly userId: UserId;
  readonly services: EngineServices;
  readonly sync: SyncTrigger;
  readonly history: HistoryProgressList;
  readonly hub: EventHub<RealtimeEvent>;
}

export const createLocalMailHandlers = ({
  userId,
  services,
  sync,
  history,
}: LocalIpcDeps): IpcInvokeHandlers =>
  mergeInvokeHandlers(
    createThreadHandlers(services, userId),
    createMessageHandlers(services, userId),
    createSearchHandlers(services, userId),
    createLabelHandlers(services, userId),
    createSyncHandlers(sync, history, { stats: () => services.offlineStats.forUser(userId) }),
    createAttachmentHandlers(services, userId),
    createAccountHandlers(services, userId),
    createFolderHandlers(services, userId),
    createSettingsHandlers(services, userId),
  );

export const createLocalInvokeHandlers = (deps: LocalIpcDeps): IpcInvokeHandlers => {
  const { services, userId } = deps;
  return mergeInvokeHandlers(
    createLocalMailHandlers(deps),
    createAiJobHandlers(services, userId),
    createTaskHandlers(services, userId),
    createComposeHandlers(services, userId),
    createDraftAttachmentHandlers(services, userId),
    createAutomationHistoryHandlers(services, userId),
    createCalendarHandlers(services, userId),
    createFailedInvitationHandlers(services, userId),
    createGoogleCalendarHandlers(services, userId),
    createTaskSystemHandlers(services, userId),
  );
};

export const createLocalStreamHandlers = (hub: EventHub<RealtimeEvent>): IpcStreamHandlers =>
  createEventStreamHandlers(hub);
