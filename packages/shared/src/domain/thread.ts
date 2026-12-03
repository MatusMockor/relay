import { z } from 'zod';
import { AddressSchema } from './address';
import {
  AccountIdSchema,
  AiJobIdSchema,
  LabelIdSchema,
  SplitIdSchema,
  TaskIdSchema,
  ThreadIdSchema,
} from './ids';
import { MessageSchema } from './message';
import { IsoDateTimeSchema, JiraKeySchema } from './primitives';
import { TaskPrioritySchema } from './task-priority';

export const ThreadStateSchema = z.enum(['inbox', 'done', 'trash', 'spam', 'reminder']);
export type ThreadState = z.infer<typeof ThreadStateSchema>;

export const ThreadActiveTaskSchema = z.object({
  id: TaskIdSchema,
  priority: TaskPrioritySchema,
});
export type ThreadActiveTask = z.infer<typeof ThreadActiveTaskSchema>;

export const ThreadSummarySchema = z.object({
  id: ThreadIdSchema,
  accountId: AccountIdSchema,
  subject: z.string(),
  participants: z.array(AddressSchema),
  lastSender: AddressSchema.nullable().optional(),
  lastMessageAt: IsoDateTimeSchema,
  messageCount: z.number().int().positive(),
  unread: z.boolean(),
  snippet: z.string(),
  aiOneLiner: z.string().nullable(),
  jiraKey: JiraKeySchema.nullable(),
  jiraActor: z.string().min(1).nullable().default(null),
  splitIds: z.array(SplitIdSchema),
  labelIds: z.array(LabelIdSchema),
  state: ThreadStateSchema,
  markedDone: z.boolean().optional(),
  remindAt: IsoDateTimeSchema.nullable(),
  hasDraft: z.boolean(),
  activeTask: ThreadActiveTaskSchema.nullable().optional(),
});
export type ThreadSummary = z.infer<typeof ThreadSummarySchema>;

export const ChecklistItemIdSchema = z.string().min(1).max(200);

export const ChecklistItemSchema = z.object({
  id: ChecklistItemIdSchema,
  text: z.string().min(1),
  done: z.boolean(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const ReplySuggestionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(80),
  body: z.string().min(1),
});
export type ReplySuggestion = z.infer<typeof ReplySuggestionSchema>;

export const ThreadDetailSchema = z.object({
  thread: ThreadSummarySchema,
  messages: z.array(MessageSchema),
  aiSummary: z.string().nullable(),
  checklist: z.array(ChecklistItemSchema),
  replySuggestions: z.array(ReplySuggestionSchema),
});
export type ThreadDetail = z.infer<typeof ThreadDetailSchema>;

export const ThreadAiKindSchema = z.enum(['summary', 'replySuggestions']);
export type ThreadAiKind = z.infer<typeof ThreadAiKindSchema>;

export const ThreadAiJobRefSchema = z.object({ kind: ThreadAiKindSchema, jobId: AiJobIdSchema });
export type ThreadAiJobRef = z.infer<typeof ThreadAiJobRefSchema>;

export const ThreadAiStateSchema = z.object({
  pending: z.array(ThreadAiKindSchema),
  jobs: z.array(ThreadAiJobRefSchema).default([]),
});
export type ThreadAiState = z.infer<typeof ThreadAiStateSchema>;
