import type { EngineDeps } from './engine-deps';
import { AccountOrderService } from './services/accounts/account-order-service';
import type { AccountService } from './services/accounts/account-service';
import { createAccountService } from './services/accounts/create-account-service';
import { createMessageActionComponents } from './services/actions/create-message-actions-service';
import type { FolderReadService } from './services/actions/folder-read-service';
import { ProviderOpReplayer } from './services/actions/provider-op-replayer';
import type { MessageActionsService } from './services/actions/message-actions-service';
import type { AiService } from './services/ai/ai-service';
import type { AttachmentContentService } from './services/attachments/attachment-content-service';
import type { AttachmentSweeper } from './services/attachments/attachment-sweeper';
import { createAttachmentSweeper } from './services/attachments/create-attachment-sweeper';
import { createAttachmentContentService } from './services/attachments/create-attachment-content-service';
import {
  bodyOptionsOf,
  createMessageBodyService,
} from './services/bodies/create-message-body-service';
import type { MessageBodyService } from './services/bodies/message-body-service';
import type { BodyRetention } from './services/bodies/body-retention';
import { createBodyRetention, createOfflineStats } from './services/bodies/create-offline-bodies';
import type { OfflineStatsReader } from './services/bodies/offline-stats-reader';
import type { CalendarService } from './services/calendar/calendar-service';
import { createCalendarComponents } from './services/calendar/create-calendar-service';
import { createInviteComponents } from './services/calendar/create-invite-components';
import type { FailedInvitationService } from './services/calendar/failed-invitation-service';
import { createAiComponents } from './services/ai/create-ai-service';
import type { AutomationService } from './services/automations/automation-service';
import type { AutomationHistoryService } from './services/automations/history/automation-history-service';
import { createAutomationComponents } from './services/automations/create-automation-components';
import { ComposeMailForwarder } from './services/automations/forward/compose-mail-forwarder';
import { DeferredMailForwarder } from './services/automations/forward/mail-forwarder';
import { createGoogleCalendarComponents } from './services/google-calendar/create-google-calendar-service';
import type { GoogleCalendarService } from './services/google-calendar/google-calendar-service';
import type { ComposeService } from './services/compose/compose-service';
import { createComposeService } from './services/compose/create-compose-service';
import { SentMessageRecorder } from './services/compose/sent-message-recorder';
import { createFolderService } from './services/folders/create-folder-service';
import type { FolderService } from './services/folders/folder-service';
import { InboxQueryService } from './services/inbox/inbox-query-service';
import { LabelQueryService } from './services/inbox/label-query-service';
import { createLabelService } from './services/labels/create-label-service';
import type { LabelService } from './services/labels/label-service';
import { ReminderService } from './services/reminders/reminder-service';
import { createServerSearchService } from './services/search/create-server-search-service';
import type { ServerSearchService } from './services/search/server-search-service';
import { SettingsService } from './services/settings/settings-service';
import { EngineEvents } from './services/shared/engine-events';
import { LingeringSessions } from './services/shared/lingering-sessions';
import { MailProviderSessions } from './services/shared/mail-provider-sessions';
import { RoleMailboxEnsurer } from './services/shared/role-mailbox-ensurer';
import { systemIntervalTimer } from './services/shared/system-interval-timer';
import {
  DEFAULT_USER_SETTINGS_POLICY,
  UserSettingsReader,
} from './services/shared/user-settings-reader';
import { createSplitService } from './services/splits/create-split-service';
import type { SplitService } from './services/splits/split-service';
import { createBodyRepairBackfills } from './services/sync/body-repair/create-body-repair';
import { CompositeArrivalListener } from './services/sync/composite-arrival-listener';
import { createSyncComponents } from './services/sync/create-sync-service';
import { SyncBackfills } from './services/sync/sync-backfill';
import type { SyncService } from './services/sync/sync-service';
import { TaskService } from './services/tasks/task-service';
import { createTaskSystemService } from './services/task-systems/create-task-system-service';
import type { TaskSystemService } from './services/task-systems/task-system-service';
import { ThreadAiPreparer } from './services/threads/thread-ai-preparer';
import { ThreadChecklistService } from './services/threads/thread-checklist-service';
import { ThreadQueryService } from './services/threads/thread-query-service';
import { UnsubscribeService } from './services/unsubscribe/unsubscribe-service';
import { createThreadDeletionService } from './services/deletion/create-thread-deletion-service';
import type { ThreadDeletionService } from './services/deletion/thread-deletion-service';
import { AccountWriteGuard } from './services/shared/account-write-guard';

export interface EngineServices {
  readonly accounts: AccountService;
  readonly accountOrder: AccountOrderService;
  readonly settings: SettingsService;
  readonly inbox: InboxQueryService;
  readonly labels: LabelQueryService;
  readonly labelAdmin: LabelService;
  readonly folders: FolderService;
  readonly threads: ThreadQueryService;
  readonly threadAi: ThreadAiPreparer;
  readonly checklist: ThreadChecklistService;
  readonly unsubscribe: UnsubscribeService;
  readonly actions: MessageActionsService;
  readonly deletion: ThreadDeletionService;
  readonly folderRead: FolderReadService;
  readonly reminders: ReminderService;
  readonly tasks: TaskService;
  readonly sync: SyncService;
  readonly compose: ComposeService;
  readonly attachments: AttachmentContentService;
  readonly bodies: MessageBodyService;
  readonly readSessions: LingeringSessions;
  readonly search: ServerSearchService;
  readonly attachmentSweeper: AttachmentSweeper;
  readonly bodyRetention: BodyRetention;
  readonly offlineStats: OfflineStatsReader;
  readonly splits: SplitService;
  readonly automations: AutomationService;
  readonly automationHistory: AutomationHistoryService;
  readonly ai: AiService;
  readonly calendar: CalendarService;
  readonly failedInvitations: FailedInvitationService;
  readonly googleCalendar: GoogleCalendarService;
  readonly taskSystems: TaskSystemService;
}

export const createEngineServices = (deps: EngineDeps): EngineServices => {
  const { repositories, unitOfWork, clock, idGenerator: ids } = deps;
  const events = new EngineEvents(deps.eventPublisher, clock);
  const sessions = new MailProviderSessions(deps.mailProviderFactory, deps.credentialVault);
  const readSessions = new LingeringSessions({
    sessions,
    clock,
    timer: deps.intervalTimer ?? systemIntervalTimer,
    idleMs: bodyOptionsOf(deps).sessionIdleMs,
  });
  const userSettings = new UserSettingsReader(repositories.settings, {
    defaults: deps.options.settings?.defaults ?? DEFAULT_USER_SETTINGS_POLICY.defaults,
    pinnedAiLocation: deps.options.settings?.pinnedAiLocation ?? null,
  });
  const roleMailboxes = new RoleMailboxEnsurer({
    mailboxes: repositories.mailboxes,
    ids,
    logger: deps.logger,
  });
  const reminders = new ReminderService({
    reminders: repositories.reminders,
    threads: repositories.threads,
    unitOfWork,
    events,
    clock,
    ids,
  });
  const tasks = new TaskService({
    tasks: repositories.tasks,
    threads: repositories.threads,
    settings: userSettings,
    events,
    clock,
    ids,
  });
  const replayer = new ProviderOpReplayer({
    messages: repositories.messages,
    mailboxes: repositories.mailboxes,
    pendingWork: repositories.pendingWork,
    roleMailboxes,
    unitOfWork,
    clock,
    logger: deps.logger,
    batchSize: deps.options.actions?.providerBatchSize,
  });
  const inbox = new InboxQueryService({
    threads: repositories.threads,
    splits: repositories.splits,
    accounts: repositories.accounts,
  });
  const guard = new AccountWriteGuard();
  const { actions, folderRead, mirror } = createMessageActionComponents(deps, {
    events,
    sessions,
    reminders,
    replayer,
    folders: inbox,
    guard,
  });
  const threads = new ThreadQueryService({
    threads: repositories.threads,
    messages: repositories.messages,
    aiResults: repositories.aiResults,
    readMarker: actions,
  });
  const ai = createAiComponents(deps, { events, threads, settings: userSettings });
  const forwarder = new DeferredMailForwarder();
  const automations = createAutomationComponents(deps, {
    events,
    settings: userSettings,
    actions,
    mirror,
    factory: ai.factory,
    tasks,
    forwarder,
  });
  const invites = createInviteComponents(deps, events);
  const sync = createSyncComponents(deps, {
    calendarParts: invites.sink,
    backfill: new SyncBackfills([invites.backfill, ...createBodyRepairBackfills(deps, events)]),
    events,
    sessions,
    tasks: automations.jiraTasks,
    arrivals: new CompositeArrivalListener([ai.oneLiners, automations.runner]),
    replayer,
  });
  const google = createGoogleCalendarComponents(deps, events);
  const calendar = createCalendarComponents(
    deps,
    events,
    new SentMessageRecorder({
      roleMailboxes,
      splits: repositories.splits,
      sessions,
      ingestor: sync.ingestor,
      unitOfWork,
      events,
      clock,
      logger: deps.logger,
    }),
    google.inviteRsvp,
  );
  const attachments = createAttachmentContentService(deps, readSessions);
  const attachmentSweeper = createAttachmentSweeper(deps);
  const compose = createComposeService(deps, {
    events,
    sessions,
    ingestor: sync.ingestor,
    roleMailboxes,
    attachmentContent: attachments,
    attachmentSweeper,
  });
  const bodies = createMessageBodyService(deps, readSessions);
  forwarder.bind(new ComposeMailForwarder(compose, bodies, deps.logger));
  return {
    accounts: createAccountService(deps, {
      events,
      attachmentSweeper,
      readSessions,
      runs: sync.runs,
    }),
    accountOrder: new AccountOrderService({ unitOfWork, events }),
    settings: new SettingsService({
      settings: repositories.settings,
      reader: userSettings,
      relocator: ai.relocator,
      events,
    }),
    inbox,
    labels: new LabelQueryService(repositories.labels),
    labelAdmin: createLabelService(deps, { events, sessions, replayer }),
    folders: createFolderService(deps, { events, sessions, roleMailboxes }),
    threads,
    threadAi: new ThreadAiPreparer({
      threads: repositories.threads,
      messages: repositories.messages,
      accounts: repositories.accounts,
      aiResults: repositories.aiResults,
      creator: ai.service,
      settings: userSettings,
      logger: deps.logger,
    }),
    checklist: new ThreadChecklistService({
      threads: repositories.threads,
      aiResults: repositories.aiResults,
    }),
    unsubscribe: new UnsubscribeService({
      messages: repositories.messages,
      ...(deps.unsubscribeSender === undefined ? {} : { sender: deps.unsubscribeSender }),
    }),
    actions,
    deletion: createThreadDeletionService(deps, { events, sessions, runs: sync.runs, guard }),
    folderRead,
    reminders,
    tasks,
    sync: sync.service,
    compose,
    attachments,
    bodies,
    readSessions,
    search: createServerSearchService(deps, readSessions, sync),
    attachmentSweeper,
    bodyRetention: createBodyRetention(deps, events),
    offlineStats: createOfflineStats(deps),
    splits: createSplitService(deps, events),
    automations: automations.service,
    automationHistory: automations.history,
    ai: ai.service,
    calendar,
    failedInvitations: invites.failed,
    googleCalendar: google.service,
    taskSystems: createTaskSystemService(deps, events),
  };
};
