import type { IpcResult, RealtimeEvent, RelayBridge } from '@relay/shared';
import { EventBus } from '../data/event-bus';
import type { MailClient } from '../data/MailClient';
import { type AttachmentFileFactory, blobAttachmentFile } from './attachment-file';
import { createLocalCalendarClient } from './local-calendar-client';
import { createLocalGoogleCalendarClient } from './local-google-calendar-client';
import { LocalEventFeed } from './local-event-feed';
import { createLocalTaskSystemClient } from './local-task-system-client';
import { unwrap } from './unwrap';

const ignore = async (result: Promise<IpcResult<unknown>>): Promise<void> => {
  await unwrap(result);
};

export interface LocalMailClientOptions {
  readonly eventRetryDelaysMs?: readonly number[];
}

export const createLocalMailClient = (
  bridge: RelayBridge,
  attachmentFiles: AttachmentFileFactory = blobAttachmentFile,
  options: LocalMailClientOptions = {},
): MailClient => {
  const bus = new EventBus<RealtimeEvent>();
  const events = new LocalEventFeed<RealtimeEvent>(
    {
      open: (handlers) => bridge.subscribe('local.events', handlers),
      canReopen: () => bridge.isRunning?.() !== false,
    },
    (event) => {
      bus.emit(event);
    },
    options.eventRetryDelaysMs,
  );
  events.start();
  return {
    kind: 'local',
    ...createLocalCalendarClient(bridge),
    ...createLocalGoogleCalendarClient(bridge),
    ...createLocalTaskSystemClient(bridge),
    listThreads: (query) => unwrap(bridge.invoke('local.threads.list', query)),
    getThread: (threadId) => unwrap(bridge.invoke('local.threads.get', { threadId })),
    getMessageBody: (messageId) => unwrap(bridge.invoke('local.messages.body', { messageId })),
    searchServer: (request) => unwrap(bridge.invoke('local.search.server', request)),
    prepareThreadAi: (threadId, timeZone) =>
      unwrap(bridge.invoke('local.threads.prepareAi', { threadId, timeZone })),
    requestThreadSummary: (threadId, timeZone) =>
      unwrap(bridge.invoke('local.threads.requestSummary', { threadId, timeZone })),
    applyThreadAction: (threadId, action) =>
      unwrap(bridge.invoke('local.threads.action', { threadId, action })),
    deleteThreadForever: (threadId) =>
      unwrap(bridge.invoke('local.threads.deleteForever', { threadId })),
    markFolderRead: (folder) => unwrap(bridge.invoke('local.threads.markFolderRead', folder)),
    getUnsubscribeOptions: (threadId) =>
      unwrap(bridge.invoke('local.threads.unsubscribeOptions', { threadId })),
    unsubscribe: (threadId, url) =>
      ignore(bridge.invoke('local.threads.unsubscribe', { threadId, url })),
    listLabels: (accountId) => unwrap(bridge.invoke('local.labels.list', { accountId })),
    createLabel: (body) => unwrap(bridge.invoke('local.labels.create', body)),
    updateLabel: (labelId, patch) =>
      unwrap(bridge.invoke('local.labels.update', { labelId, patch })),
    deleteLabel: (labelId) => ignore(bridge.invoke('local.labels.delete', { labelId })),
    downloadAttachment: async (attachmentId) =>
      attachmentFiles(await unwrap(bridge.invoke('local.attachments.content', { attachmentId }))),
    listAccounts: () => unwrap(bridge.invoke('local.accounts.list')),
    listMailboxes: (accountId) => unwrap(bridge.invoke('local.accounts.mailboxes', { accountId })),
    createFolder: (accountId, body) =>
      unwrap(bridge.invoke('local.mailboxes.create', { accountId, body })),
    updateFolder: (mailboxId, patch) =>
      unwrap(bridge.invoke('local.mailboxes.update', { mailboxId, patch })),
    deleteFolder: (mailboxId) => ignore(bridge.invoke('local.mailboxes.delete', { mailboxId })),
    createAccount: (body) => unwrap(bridge.invoke('local.accounts.create', body)),
    updateAccount: (accountId, patch) =>
      unwrap(bridge.invoke('local.accounts.update', { accountId, patch })),
    removeAccount: (accountId) => ignore(bridge.invoke('local.accounts.delete', { accountId })),
    reorderAccounts: (accountIds) =>
      unwrap(bridge.invoke('local.accounts.reorder', { accountIds: [...accountIds] })),
    testConnection: (body) => unwrap(bridge.invoke('local.accounts.testConnection', body)),
    syncNow: (accountId) => ignore(bridge.invoke('local.sync.now', { accountId })),
    refreshFolder: (request) => ignore(bridge.invoke('local.sync.folder', request)),
    historyProgress: () => unwrap(bridge.invoke('local.sync.history')),
    offlineStats: () => unwrap(bridge.invoke('local.sync.offline')),
    listDrafts: () => unwrap(bridge.invoke('local.drafts.list')),
    createDraft: (content) => unwrap(bridge.invoke('local.drafts.create', content)),
    updateDraft: (draftId, patch) =>
      unwrap(bridge.invoke('local.drafts.update', { draftId, patch })),
    deleteDraft: (draftId) => ignore(bridge.invoke('local.drafts.delete', { draftId })),
    addDraftAttachment: async (draftId, file) =>
      unwrap(
        bridge.invoke('local.drafts.attachments.add', {
          draftId,
          filename: file.filename,
          contentType: file.contentType,
          content: new Uint8Array(await file.blob.arrayBuffer()),
        }),
      ),
    removeDraftAttachment: (draftId, attachmentId) =>
      unwrap(bridge.invoke('local.drafts.attachments.remove', { draftId, attachmentId })),
    forwardAttachments: (draftId, messageId) =>
      unwrap(bridge.invoke('local.drafts.attachments.forward', { draftId, messageId })),
    send: (body) => unwrap(bridge.invoke('local.send', body)),
    lookupSentMail: (input) => unwrap(bridge.invoke('local.send.lookup', input)),
    listScheduled: () => unwrap(bridge.invoke('local.scheduled.list')),
    cancelScheduled: (scheduledSendId) =>
      ignore(bridge.invoke('local.scheduled.cancel', { scheduledSendId })),
    listSplits: () => unwrap(bridge.invoke('local.splits.list')),
    replaceSplits: (splits) => unwrap(bridge.invoke('local.splits.replace', { splits })),
    previewSplit: (body) => unwrap(bridge.invoke('local.splits.preview', body)),
    listAutomations: () => unwrap(bridge.invoke('local.automations.list')),
    replaceAutomations: (automations) =>
      unwrap(bridge.invoke('local.automations.replace', { automations })),
    restoreDefaultAutomation: () => unwrap(bridge.invoke('local.automations.restoreDefault')),
    applyAutomation: (automationId) =>
      unwrap(bridge.invoke('local.automations.apply', { automationId })),
    previewAutomation: (body) => unwrap(bridge.invoke('local.automations.preview', body)),
    automationHistory: (automationId) =>
      unwrap(bridge.invoke('local.automations.history', { automationId })),
    undoAutomationActivity: (automationId, activityId) =>
      unwrap(bridge.invoke('local.automations.undoActivity', { automationId, activityId })),
    undoAutomationSince: (automationId, since) =>
      unwrap(bridge.invoke('local.automations.undoSince', { automationId, since })),
    listTasks: (query) => unwrap(bridge.invoke('local.tasks.list', query)),
    createTask: (input) => unwrap(bridge.invoke('local.tasks.create', input)),
    updateTask: (taskId, patch) => unwrap(bridge.invoke('local.tasks.update', { taskId, patch })),
    updateChecklistItem: (threadId, item) =>
      unwrap(bridge.invoke('local.threads.updateChecklist', { threadId, item })),
    getSettings: () => unwrap(bridge.invoke('local.settings.get')),
    updateSettings: (patch) => unwrap(bridge.invoke('local.settings.update', patch)),
    listAiRunners: () => unwrap(bridge.invoke('ai.detectRunners')),
    listAiModels: () => unwrap(bridge.invoke('ai.listModels')),
    refreshAiModels: () => unwrap(bridge.invoke('ai.refreshModels')),
    getAiJob: (jobId) => unwrap(bridge.invoke('local.ai.getJob', { jobId })),
    runAi: (request, listener) =>
      bridge.subscribe(
        'ai.run',
        {
          onEvent: listener,
          onError: (error) => {
            listener({ type: 'failed', code: 'process_failed', message: error.message });
          },
        },
        request,
      ),
    subscribe: (listener) => bus.subscribe(listener),
    onRealtimeConnected: (listener) => events.onReconnected(listener),
    dispose: () => {
      events.dispose();
      bus.clear();
    },
  };
};
