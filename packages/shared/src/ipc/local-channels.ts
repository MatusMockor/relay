import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import {
  CreateAccountBodySchema,
  ReorderAccountsBodySchema,
  TestConnectionBodySchema,
  TestConnectionResponseSchema,
  UpdateAccountBodySchema,
} from '../api/endpoints/accounts';
import {
  CreateDraftBodySchema,
  SendBodySchema,
  SendResponseSchema,
  UpdateDraftBodySchema,
} from '../api/endpoints/compose';
import { CreateFolderBodySchema, UpdateFolderBodySchema } from '../api/endpoints/folders';
import {
  CreateLabelBodySchema,
  LabelListQuerySchema,
  UpdateLabelBodySchema,
} from '../api/endpoints/labels';
import {
  ApplyAutomationResponseSchema,
  ReplaceAutomationsBodySchema,
} from '../api/endpoints/automations';
import {
  AutomationPreviewBodySchema,
  AutomationPreviewResponseSchema,
} from '../api/endpoints/automation-preview';
import { ServerSearchRequestSchema, ServerSearchResponseSchema } from '../api/endpoints/search';
import { SplitPreviewBodySchema, SplitPreviewResponseSchema } from '../api/endpoints/split-preview';
import { ReplaceSplitsBodySchema } from '../api/endpoints/splits';
import { TaskListQuerySchema, TaskPageSchema, UpdateTaskBodySchema } from '../api/endpoints/tasks';
import {
  ChecklistResponseSchema,
  MarkFolderReadBodySchema,
  MarkFolderReadResponseSchema,
  PrepareThreadAiQuerySchema,
  ThreadListQuerySchema,
  ThreadPageSchema,
  UpdateChecklistItemBodySchema,
} from '../api/endpoints/threads';
import { MailAccountSchema } from '../domain/account';
import { AiJobSchema } from '../domain/ai';
import { AutomationEntriesSchema } from '../domain/automation-entry';
import { DraftSchema, MAX_ATTACHMENT_BYTES } from '../domain/draft';
import { FolderRefreshRequestSchema } from '../domain/folder-refresh';
import { HistoryProgressSchema } from '../domain/history-progress';
import { OfflineStatsSchema } from '../domain/offline-window';
import {
  AccountIdSchema,
  AiJobIdSchema,
  AttachmentIdSchema,
  AutomationIdSchema,
  DraftIdSchema,
  LabelIdSchema,
  MailboxIdSchema,
  MessageIdSchema,
  ScheduledSendIdSchema,
  TaskIdSchema,
  ThreadIdSchema,
} from '../domain/ids';
import { LabelSchema } from '../domain/label';
import { MailboxSchema } from '../domain/mailbox';
import { MessageBodyResultSchema } from '../domain/message-body';
import { ScheduledSendSchema } from '../domain/scheduled-send';
import { SentLookupInputSchema, SentLookupSchema } from '../domain/sent-lookup';
import { UserSettingsPatchSchema, UserSettingsSchema } from '../domain/settings';
import { SplitEntriesSchema } from '../domain/split-entry';
import { ManualTaskInputSchema, TaskSchema } from '../domain/task';
import { ThreadAiStateSchema, ThreadDetailSchema, ThreadSummarySchema } from '../domain/thread';
import { ThreadDeletionSchema } from '../domain/thread-deletion';
import { ThreadActionSchema } from '../domain/thread-action';
import { UnsubscribeOptionsSchema, UnsubscribeRequestSchema } from '../domain/unsubscribe';
import { RealtimeEventSchema } from '../realtime/events';
import { invokeChannel, streamChannel } from './define';

const accountRef = z.object({ accountId: AccountIdSchema });

export const LocalAttachmentContentSchema = z.object({
  filename: z.string().nullable(),
  contentType: z.string().min(1),
  contentBase64: z.base64(),
});
export type LocalAttachmentContent = z.infer<typeof LocalAttachmentContentSchema>;

const threadAiRequest = PrepareThreadAiQuerySchema.extend({ threadId: ThreadIdSchema });

export const localInvokeChannels = {
  'local.threads.list': invokeChannel(ThreadListQuerySchema, ThreadPageSchema),
  'local.threads.get': invokeChannel(z.object({ threadId: ThreadIdSchema }), ThreadDetailSchema),
  'local.threads.prepareAi': invokeChannel(threadAiRequest, ThreadAiStateSchema),
  'local.threads.requestSummary': invokeChannel(threadAiRequest, ThreadAiStateSchema),
  'local.threads.action': invokeChannel(
    z.object({ threadId: ThreadIdSchema, action: ThreadActionSchema }),
    ThreadSummarySchema,
  ),
  'local.threads.deleteForever': invokeChannel(
    z.object({ threadId: ThreadIdSchema }),
    ThreadDeletionSchema,
  ),
  'local.threads.markFolderRead': invokeChannel(
    MarkFolderReadBodySchema,
    MarkFolderReadResponseSchema,
  ),
  'local.threads.updateChecklist': invokeChannel(
    z.object({ threadId: ThreadIdSchema, item: UpdateChecklistItemBodySchema }),
    ChecklistResponseSchema,
  ),
  'local.threads.unsubscribeOptions': invokeChannel(
    z.object({ threadId: ThreadIdSchema }),
    UnsubscribeOptionsSchema,
  ),
  'local.threads.unsubscribe': invokeChannel(
    UnsubscribeRequestSchema.extend({ threadId: ThreadIdSchema }),
    OkResponseSchema,
  ),
  'local.messages.body': invokeChannel(
    z.object({ messageId: MessageIdSchema }),
    MessageBodyResultSchema,
  ),
  'local.search.server': invokeChannel(ServerSearchRequestSchema, ServerSearchResponseSchema),
  'local.ai.getJob': invokeChannel(z.object({ jobId: AiJobIdSchema }), AiJobSchema),
  'local.labels.list': invokeChannel(LabelListQuerySchema, z.array(LabelSchema)),
  'local.labels.create': invokeChannel(CreateLabelBodySchema, LabelSchema),
  'local.labels.update': invokeChannel(
    z.object({ labelId: LabelIdSchema, patch: UpdateLabelBodySchema }),
    LabelSchema,
  ),
  'local.labels.delete': invokeChannel(z.object({ labelId: LabelIdSchema }), OkResponseSchema),
  'local.accounts.list': invokeChannel(z.undefined(), z.array(MailAccountSchema)),
  'local.accounts.create': invokeChannel(CreateAccountBodySchema, MailAccountSchema),
  'local.accounts.update': invokeChannel(
    accountRef.extend({ patch: UpdateAccountBodySchema }),
    MailAccountSchema,
  ),
  'local.accounts.delete': invokeChannel(accountRef, OkResponseSchema),
  'local.accounts.reorder': invokeChannel(ReorderAccountsBodySchema, z.array(MailAccountSchema)),
  'local.accounts.testConnection': invokeChannel(
    TestConnectionBodySchema,
    TestConnectionResponseSchema,
  ),
  'local.accounts.mailboxes': invokeChannel(accountRef, z.array(MailboxSchema)),
  'local.mailboxes.create': invokeChannel(
    accountRef.extend({ body: CreateFolderBodySchema }),
    MailboxSchema,
  ),
  'local.mailboxes.update': invokeChannel(
    z.object({ mailboxId: MailboxIdSchema, patch: UpdateFolderBodySchema }),
    MailboxSchema,
  ),
  'local.mailboxes.delete': invokeChannel(
    z.object({ mailboxId: MailboxIdSchema }),
    OkResponseSchema,
  ),
  'local.sync.now': invokeChannel(
    z.object({ accountId: AccountIdSchema.optional() }),
    OkResponseSchema,
  ),
  'local.sync.folder': invokeChannel(FolderRefreshRequestSchema, OkResponseSchema),
  'local.sync.history': invokeChannel(z.undefined(), z.array(HistoryProgressSchema)),
  'local.sync.offline': invokeChannel(z.undefined(), OfflineStatsSchema),
  'local.settings.get': invokeChannel(z.undefined(), UserSettingsSchema),
  'local.settings.update': invokeChannel(UserSettingsPatchSchema, UserSettingsSchema),
  'local.tasks.list': invokeChannel(TaskListQuerySchema, TaskPageSchema),
  'local.tasks.create': invokeChannel(ManualTaskInputSchema, TaskSchema),
  'local.tasks.update': invokeChannel(
    z.object({ taskId: TaskIdSchema, patch: UpdateTaskBodySchema }),
    TaskSchema,
  ),
  'local.splits.list': invokeChannel(z.undefined(), SplitEntriesSchema),
  'local.splits.replace': invokeChannel(ReplaceSplitsBodySchema, SplitEntriesSchema),
  'local.splits.preview': invokeChannel(SplitPreviewBodySchema, SplitPreviewResponseSchema),
  'local.automations.list': invokeChannel(z.undefined(), AutomationEntriesSchema),
  'local.automations.replace': invokeChannel(ReplaceAutomationsBodySchema, AutomationEntriesSchema),
  'local.automations.restoreDefault': invokeChannel(z.undefined(), AutomationEntriesSchema),
  'local.automations.preview': invokeChannel(
    AutomationPreviewBodySchema,
    AutomationPreviewResponseSchema,
  ),
  'local.automations.apply': invokeChannel(
    z.object({ automationId: AutomationIdSchema }),
    ApplyAutomationResponseSchema,
  ),
  'local.drafts.list': invokeChannel(z.undefined(), z.array(DraftSchema)),
  'local.drafts.create': invokeChannel(CreateDraftBodySchema, DraftSchema),
  'local.drafts.update': invokeChannel(
    z.object({ draftId: DraftIdSchema, patch: UpdateDraftBodySchema }),
    DraftSchema,
  ),
  'local.drafts.delete': invokeChannel(z.object({ draftId: DraftIdSchema }), OkResponseSchema),
  'local.attachments.content': invokeChannel(
    z.object({
      attachmentId: AttachmentIdSchema,
      maxBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES).optional(),
    }),
    LocalAttachmentContentSchema,
  ),
  'local.send': invokeChannel(SendBodySchema, SendResponseSchema),
  'local.send.lookup': invokeChannel(SentLookupInputSchema, SentLookupSchema),
  'local.scheduled.list': invokeChannel(z.undefined(), z.array(ScheduledSendSchema)),
  'local.scheduled.cancel': invokeChannel(
    z.object({ scheduledSendId: ScheduledSendIdSchema }),
    OkResponseSchema,
  ),
};

export const localStreamChannels = {
  'local.events': streamChannel(z.undefined(), RealtimeEventSchema),
};
