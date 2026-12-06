import {
  type DraftContent,
  DraftContentSchema,
  IsoDateTimeSchema,
  MessageIdHeaderSchema,
  ThreadIdSchema,
} from '@relay/shared';
import { z } from 'zod';

export const MAX_EARLIER_UNCERTAIN = 20;

export const JournaledSendSchema = z.object({
  id: z.string().min(1),
  state: z.enum(['pending', 'sending', 'failed', 'uncertain', 'reopened', 'delivered']),
  owner: z.string().min(1),
  draft: DraftContentSchema,
  recipientText: z.string(),
  subject: z.string(),
  messageIdHeader: MessageIdHeaderSchema,
  earlierUncertain: z.array(MessageIdHeaderSchema).max(MAX_EARLIER_UNCERTAIN),
  uncertainSeen: z.boolean(),
  thread: z.object({ threadId: ThreadIdSchema, origin: z.string() }).nullable(),
  replied: z
    .object({
      threadId: ThreadIdSchema,
      remindAt: IsoDateTimeSchema.nullable(),
      actedAfter: z.boolean(),
    })
    .nullable(),
  updatedAt: IsoDateTimeSchema,
  error: z.string().nullable(),
});
export type JournaledSend = z.infer<typeof JournaledSendSchema>;

export type JournalState = JournaledSend['state'];

export type NewJournaledSend = Omit<JournaledSend, 'owner' | 'updatedAt'>;

export interface ExpectedAttempt {
  readonly messageIdHeader: string;
  readonly state: JournalState;
}

export interface DraftEdit {
  readonly draft: DraftContent;
  readonly recipientText: string;
  readonly subject: string;
}

export interface ResendAttempt extends DraftEdit {
  readonly messageIdHeader: string;
  readonly replied: JournaledSend['replied'];
}

export const holdsAttempt = (entry: JournaledSend, expected: ExpectedAttempt): boolean =>
  entry.messageIdHeader === expected.messageIdHeader && entry.state === expected.state;

export const mayHaveLeft = (state: JournalState): boolean =>
  state === 'uncertain' || state === 'sending';

export const carryUncertain = (entry: JournaledSend): JournaledSend => {
  if (!mayHaveLeft(entry.state)) {
    return entry;
  }
  return {
    ...entry,
    earlierUncertain: [...entry.earlierUncertain, entry.messageIdHeader].slice(
      -MAX_EARLIER_UNCERTAIN,
    ),
    uncertainSeen: true,
  };
};

export const reopenedEntry = (entry: JournaledSend): JournaledSend => ({
  ...carryUncertain(entry),
  state: 'reopened',
  error: null,
});

export const resentEntry = (entry: JournaledSend, attempt: ResendAttempt): JournaledSend => ({
  ...carryUncertain(entry),
  state: 'pending',
  draft: attempt.draft,
  recipientText: attempt.recipientText,
  subject: attempt.subject,
  messageIdHeader: attempt.messageIdHeader,
  replied: attempt.replied === null ? null : { ...attempt.replied, actedAfter: false },
  error: null,
});

export const actedEntry = (entry: JournaledSend): JournaledSend =>
  entry.replied === null ? entry : { ...entry, replied: { ...entry.replied, actedAfter: true } };

export const sendingEntry = (entry: JournaledSend, actedAfter: boolean): JournaledSend => ({
  ...(actedAfter ? actedEntry(entry) : entry),
  state: 'sending',
  error: null,
});
