import type {
  AccountId,
  AiEvent,
  AiJob,
  AiJobId,
  ApplyAutomationResponse,
  AttachmentId,
  AutomationEntry,
  AutomationActivityId,
  AutomationHistoryResponse,
  AutomationId,
  AutomationReplaceItem,
  FolderRefreshRequest,
  AutomationPreviewBody,
  AutomationPreviewResponse,
  ChecklistResponse,
  CreateFolderBody,
  AiRunnerInfo,
  AiRunnerModels,
  AiRunRequest,
  CreateAccountBody,
  CreateLabelBody,
  DraftAttachment,
  DraftAttachmentAdded,
  DraftAttachmentsForwarded,
  DraftContent,
  DraftId,
  HistoryProgress,
  OfflineStats,
  Label,
  LabelId,
  ManualTaskInput,
  MailAccount,
  Mailbox,
  MailboxId,
  MarkFolderReadBody,
  MarkFolderReadResponse,
  MessageBodyResult,
  MessageId,
  Draft,
  RealtimeEvent,
  ScheduledSend,
  ScheduledSendId,
  SentLookup,
  SentLookupInput,
  SendBody,
  ServerSearchRequest,
  ServerSearchResponse,
  SendResponse,
  SplitEntry,
  SplitPreviewBody,
  SplitPreviewResponse,
  SplitReplaceItem,
  Task,
  TaskId,
  TaskListQuery,
  TaskPage,
  TestConnectionBody,
  TestConnectionResponse,
  ThreadAction,
  ThreadAiState,
  ThreadDetail,
  ThreadId,
  ThreadListQuery,
  ThreadPage,
  ThreadDeletion,
  ThreadSummary,
  UndoAutomationActivityResponse,
  UndoAutomationSinceResponse,
  UpdateAccountBody,
  UpdateChecklistItemBody,
  UpdateDraftBody,
  UpdateLabelBody,
  UpdateFolderBody,
  UnsubscribeOptions,
  UnsubscribeUrl,
  UpdateTaskBody,
  UserSettings,
  UserSettingsPatch,
} from '@relay/shared';

import type { CalendarClient } from './CalendarClient';
import type { GoogleCalendarClient } from './GoogleCalendarClient';
import type { TaskSystemClient } from './TaskSystemClient';

export type MailClientKind = 'remote' | 'local' | 'demo';

export type ThreadListParams = Omit<ThreadListQuery, 'limit'> & { readonly limit?: number };
export type TaskListParams = Omit<TaskListQuery, 'limit'> & { readonly limit?: number };
export type CreateDraftInput = Omit<DraftContent, 'attachments'> & {
  readonly attachments?: DraftAttachment[];
};

export interface AttachmentUploadInput {
  readonly filename: string;
  readonly contentType: string;
  readonly blob: Blob;
}

export interface AttachmentFile {
  readonly contentType: string;
  readonly blob: Blob;
}

export type MailEventListener = (event: RealtimeEvent) => void;
export type AiEventListener = (event: AiEvent) => void;
export type Unsubscribe = () => void;

export interface ThreadReader {
  listThreads(params: ThreadListParams): Promise<ThreadPage>;
  getThread(threadId: ThreadId): Promise<ThreadDetail>;
  getMessageBody(messageId: MessageId): Promise<MessageBodyResult>;
  prepareThreadAi(threadId: ThreadId, timeZone: string): Promise<ThreadAiState>;
  requestThreadSummary(threadId: ThreadId, timeZone: string): Promise<ThreadAiState>;
  applyThreadAction(threadId: ThreadId, action: ThreadAction): Promise<ThreadSummary>;
  deleteThreadForever(threadId: ThreadId): Promise<ThreadDeletion>;
  markFolderRead(folder: MarkFolderReadBody): Promise<MarkFolderReadResponse>;
  getUnsubscribeOptions(threadId: ThreadId): Promise<UnsubscribeOptions>;
  unsubscribe(threadId: ThreadId, confirmedUrl: UnsubscribeUrl): Promise<void>;
  listLabels(accountId?: AccountId): Promise<Label[]>;
  downloadAttachment(attachmentId: AttachmentId): Promise<AttachmentFile>;
}

export interface ServerSearcher {
  searchServer(request: ServerSearchRequest): Promise<ServerSearchResponse>;
}

export interface AccountManager {
  listAccounts(): Promise<MailAccount[]>;
  createAccount(body: CreateAccountBody): Promise<MailAccount>;
  updateAccount(accountId: AccountId, patch: UpdateAccountBody): Promise<MailAccount>;
  removeAccount(accountId: AccountId): Promise<void>;
  reorderAccounts(accountIds: readonly AccountId[]): Promise<MailAccount[]>;
  testConnection(body: TestConnectionBody): Promise<TestConnectionResponse>;
  listMailboxes(accountId: AccountId): Promise<Mailbox[]>;
  syncNow(accountId?: AccountId): Promise<void>;
  refreshFolder(request: FolderRefreshRequest): Promise<void>;
  historyProgress(): Promise<HistoryProgress[]>;
  offlineStats(): Promise<OfflineStats>;
}

export interface FolderManager {
  createFolder(accountId: AccountId, body: CreateFolderBody): Promise<Mailbox>;
  updateFolder(mailboxId: MailboxId, patch: UpdateFolderBody): Promise<Mailbox>;
  deleteFolder(mailboxId: MailboxId): Promise<void>;
}

export interface Composer {
  listDrafts(): Promise<Draft[]>;
  createDraft(content: CreateDraftInput): Promise<Draft>;
  updateDraft(draftId: DraftId, patch: UpdateDraftBody): Promise<Draft>;
  deleteDraft(draftId: DraftId): Promise<void>;
  addDraftAttachment(draftId: DraftId, file: AttachmentUploadInput): Promise<DraftAttachmentAdded>;
  removeDraftAttachment(draftId: DraftId, attachmentId: AttachmentId): Promise<Draft>;
  forwardAttachments(draftId: DraftId, messageId: MessageId): Promise<DraftAttachmentsForwarded>;
  send(body: SendBody): Promise<SendResponse>;
  lookupSentMail(input: SentLookupInput): Promise<SentLookup>;
  listScheduled(): Promise<ScheduledSend[]>;
  cancelScheduled(scheduledSendId: ScheduledSendId): Promise<void>;
}

export interface Organizer {
  listSplits(): Promise<SplitEntry[]>;
  replaceSplits(splits: SplitReplaceItem[]): Promise<SplitEntry[]>;
  previewSplit(body: SplitPreviewBody): Promise<SplitPreviewResponse>;
  createLabel(body: CreateLabelBody): Promise<Label>;
  updateLabel(labelId: LabelId, patch: UpdateLabelBody): Promise<Label>;
  deleteLabel(labelId: LabelId): Promise<void>;
  listAutomations(): Promise<AutomationEntry[]>;
  replaceAutomations(automations: AutomationReplaceItem[]): Promise<AutomationEntry[]>;
  restoreDefaultAutomation(): Promise<AutomationEntry[]>;
  applyAutomation(automationId: AutomationId): Promise<ApplyAutomationResponse>;
  previewAutomation(body: AutomationPreviewBody): Promise<AutomationPreviewResponse>;
  automationHistory(automationId: AutomationId): Promise<AutomationHistoryResponse>;
  undoAutomationActivity(
    automationId: AutomationId,
    activityId: AutomationActivityId,
  ): Promise<UndoAutomationActivityResponse>;
  undoAutomationSince(
    automationId: AutomationId,
    since: string,
  ): Promise<UndoAutomationSinceResponse>;
  listTasks(params: TaskListParams): Promise<TaskPage>;
  createTask(input: ManualTaskInput): Promise<Task>;
  updateTask(taskId: TaskId, patch: UpdateTaskBody): Promise<Task>;
  updateChecklistItem(
    threadId: ThreadId,
    item: UpdateChecklistItemBody,
  ): Promise<ChecklistResponse>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: UserSettingsPatch): Promise<UserSettings>;
}

export interface AiAssistant {
  listAiRunners(): Promise<AiRunnerInfo[]>;
  listAiModels(): Promise<AiRunnerModels[]>;
  refreshAiModels(): Promise<AiRunnerModels[]>;
  getAiJob(jobId: AiJobId): Promise<AiJob>;
  runAi(request: AiRunRequest, listener: AiEventListener): Unsubscribe;
}

export interface MailClient
  extends ThreadReader,
    ServerSearcher,
    AccountManager,
    FolderManager,
    Composer,
    Organizer,
    AiAssistant,
    CalendarClient,
    GoogleCalendarClient,
    TaskSystemClient {
  readonly kind: MailClientKind;
  subscribe(listener: MailEventListener): Unsubscribe;
  onRealtimeConnected(listener: () => void): Unsubscribe;
  dispose(): void;
}

export type { DraftContent };
