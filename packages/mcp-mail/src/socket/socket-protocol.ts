import {
  AccountIdSchema,
  CalendarInvitationSchema,
  CalendarOccurrenceSchema,
  DraftContentSchema,
  DraftSchema,
  FolderViewSchema,
  IsoDateTimeSchema,
  LabelIdSchema,
  MailboxIdSchema,
  SplitIdSchema,
  TaskPrioritySchema,
  TaskSchema,
  TaskStateSchema,
  ThreadDetailSchema,
  ThreadIdSchema,
  ThreadSummarySchema,
  TimeZoneSchema,
} from '@relay/shared/domain';
import { z } from 'zod';
import { CHAT_SOCKET_METHODS } from '../chat/chat-socket-protocol';

export const HelloSchema = z.object({ type: z.literal('hello'), token: z.string().min(1) });
export const HelloReplySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('rejected'), message: z.string() }),
]);

const MAIL_SOCKET_METHODS = [
  'listFolder',
  'getThread',
  'listTasks',
  'createTask',
  'createDraft',
  'listEvents',
  'getThreadEvents',
] as const;
export type MailSocketMethodName = (typeof MAIL_SOCKET_METHODS)[number];

export const SocketRequestSchema = z.object({
  id: z.number().int().nonnegative(),
  method: z.enum([...MAIL_SOCKET_METHODS, ...CHAT_SOCKET_METHODS]),
  params: z.unknown(),
});
export type SocketRequest = z.infer<typeof SocketRequestSchema>;
export type SocketMethodName = SocketRequest['method'];

export const SocketResponseSchema = z.discriminatedUnion('ok', [
  z.object({ id: z.number().int(), ok: z.literal(true), result: z.unknown() }),
  z.object({ id: z.number().int(), ok: z.literal(false), error: z.string() }),
]);
export type SocketResponse = z.infer<typeof SocketResponseSchema>;

const pageOf = <Item extends z.ZodType>(item: Item) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

const PageRequestShape = {
  cursor: z.string().nullable(),
  limit: z.number().int().min(1).max(200),
};

export const SOCKET_SCHEMAS = {
  listFolder: {
    params: z.object({
      view: FolderViewSchema,
      accountId: AccountIdSchema.nullable(),
      splitId: SplitIdSchema.nullable(),
      labelId: LabelIdSchema.nullable(),
      mailboxId: MailboxIdSchema.nullable(),
      search: z.string().nullable(),
      ...PageRequestShape,
    }),
    result: pageOf(ThreadSummarySchema),
  },
  getThread: {
    params: z.object({ threadId: ThreadIdSchema }),
    result: ThreadDetailSchema.nullable(),
  },
  listTasks: {
    params: z.object({ state: TaskStateSchema.nullable(), ...PageRequestShape }),
    result: pageOf(TaskSchema),
  },
  createTask: {
    params: z.object({
      threadId: ThreadIdSchema.nullable(),
      title: z.string().min(1).max(500),
      aiWhat: z.string().nullable(),
      priority: TaskPrioritySchema.optional(),
    }),
    result: TaskSchema,
  },
  createDraft: { params: DraftContentSchema, result: DraftSchema },
  listEvents: {
    params: z.object({
      from: IsoDateTimeSchema,
      to: IsoDateTimeSchema,
      limit: z.number().int().min(1).max(200),
    }),
    result: z.object({
      timeZone: TimeZoneSchema,
      occurrences: z.array(CalendarOccurrenceSchema),
    }),
  },
  getThreadEvents: {
    params: z.object({ threadId: ThreadIdSchema }),
    result: z.object({
      timeZone: TimeZoneSchema,
      invitations: z.array(CalendarInvitationSchema),
    }),
  },
} as const satisfies Record<MailSocketMethodName, { params: z.ZodType; result: z.ZodType }>;
