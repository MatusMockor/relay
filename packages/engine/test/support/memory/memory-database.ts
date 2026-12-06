import type {
  AccountId,
  AiJob,
  AiJobId,
  AiResult,
  Automation,
  CalendarEventId,
  CalendarConnectionId,
  CalendarSubscriptionId,
  Draft,
  DraftId,
  Label,
  LabelId,
  MailAccount,
  Mailbox,
  MailboxId,
  Message,
  MessageId,
  Reminder,
  ReminderId,
  ScheduledSend,
  ScheduledSendId,
  GoogleCalendarId,
  Split,
  Task,
  TaskId,
  TaskSystemConnectionId,
  ThreadId,
  ThreadSummary,
  UserId,
  UserSettings,
  UnsupportedAutomation,
  UnsupportedSplit,
} from '@relay/shared/domain';
import type {
  AutomationActivityRecord,
  CalendarSubscriptionRecord,
  GoogleCalendarRecord,
  GoogleConnectionRecord,
  HistoryCursor,
  MailboxSyncState,
  MessageHeaders,
  PendingWork,
  StoredCalendarEvent,
  SyncRetry,
  TaskSystemConnectionRecord,
} from '../../../src';

export interface StoredDraft {
  readonly userId: UserId;
  readonly draft: Draft;
}

export interface StoredEffectGates {
  readonly jira: string | null;
  readonly invite: string | null;
}

export class MemoryTables {
  readonly accounts = new Map<AccountId, MailAccount>();
  readonly accountPositions = new Map<AccountId, number>();
  readonly mailboxes = new Map<MailboxId, Mailbox>();
  readonly messages = new Map<MessageId, Message>();
  readonly messageHeaders = new Map<MessageId, MessageHeaders>();
  readonly messageAliases = new Map<MessageId, MessageId>();
  readonly messageEffects = new Map<MessageId, StoredEffectGates>();
  readonly threads = new Map<ThreadId, ThreadSummary>();
  readonly labels = new Map<LabelId, Label>();
  readonly splits = new Map<UserId, Split[]>();
  readonly unsupportedSplits = new Map<UserId, UnsupportedSplit[]>();
  readonly automations = new Map<UserId, Automation[]>();
  readonly unsupportedAutomations = new Map<UserId, UnsupportedAutomation[]>();
  readonly automationRuns = new Set<string>();
  readonly automationActivity: AutomationActivityRecord[] = [];
  readonly removedPresets = new Set<string>();
  readonly tasks = new Map<TaskId, Task>();
  readonly reminders = new Map<ReminderId, Reminder>();
  readonly drafts = new Map<DraftId, StoredDraft>();
  readonly draftSendClaims = new Map<DraftId, string>();
  readonly draftSendRenewals = new Map<DraftId, string>();
  readonly scheduledSends = new Map<ScheduledSendId, ScheduledSend>();
  readonly scheduledSendClaims = new Map<ScheduledSendId, string>();
  readonly scheduledSendRenewals = new Map<ScheduledSendId, string>();
  readonly settings = new Map<UserId, UserSettings>();
  readonly aiResults: AiResult[] = [];
  readonly aiJobs = new Map<AiJobId, AiJob>();
  readonly aiJobLeases = new Map<AiJobId, { owner: string; leaseUntil: string }>();
  readonly unindexedAiJobs = new Set<AiJobId>();
  readonly syncStates = new Map<MailboxId, MailboxSyncState>();
  readonly syncRetries = new Map<string, SyncRetry>();
  readonly historyCursors = new Map<MailboxId, HistoryCursor>();
  readonly historyFlagOffsets = new Map<MailboxId, number>();
  readonly pendingWork = new Map<string, PendingWork>();
  readonly calendarEvents = new Map<CalendarEventId, StoredCalendarEvent>();
  readonly calendarSubscriptions = new Map<CalendarSubscriptionId, CalendarSubscriptionRecord>();
  readonly googleConnections = new Map<CalendarConnectionId, GoogleConnectionRecord>();
  readonly googleCalendars = new Map<GoogleCalendarId, GoogleCalendarRecord>();
  readonly googleEventRefs = new Map<CalendarEventId, { remoteId: string; etag: string }>();
  readonly taskSystemConnections = new Map<TaskSystemConnectionId, TaskSystemConnectionRecord>();
}

export class MemoryDatabase {
  private current = new MemoryTables();

  get tables(): MemoryTables {
    return this.current;
  }

  snapshot(): MemoryTables {
    return Object.assign(new MemoryTables(), structuredClone(this.current));
  }

  restore(tables: MemoryTables): void {
    this.current = tables;
  }

  ownerOf(accountId: AccountId): UserId | null {
    return this.current.accounts.get(accountId)?.userId ?? null;
  }

  ownsAccount(userId: UserId, accountId: AccountId): boolean {
    return this.ownerOf(accountId) === userId;
  }
}

export const offsetPage = <Item>(
  items: readonly Item[],
  cursor: string | null,
  limit: number,
): { items: Item[]; nextCursor: string | null } => {
  const start = cursor === null ? 0 : Number(cursor);
  const slice = items.slice(start, start + limit);
  const next = start + slice.length;
  return { items: slice, nextCursor: next < items.length ? String(next) : null };
};
