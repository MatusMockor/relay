import { AccountIdSchema, type DraftContent, ThreadIdSchema } from '@relay/shared';
import type {
  JournaledSend,
  JournalState,
  NewJournaledSend,
  ReopenBasis,
} from '../../src/features/compose/journaled-send';
import { SendJournal } from '../../src/features/compose/send-journal';
import { VersionedJournalFiles } from '../../src/features/compose/journal-files';
import type { NodeJournalFolder } from './node-journal-folder';

export const FIXED_NOW = new Date('2026-12-06T10:00:00.000Z');

export const threadIdOf = (key: string) => ThreadIdSchema.parse(`thr_${key}`);

export const attemptId = (attempt: number): string => `<attempt-${String(attempt)}@relay.test>`;

export const basisOf = (states: readonly JournalState[], attempt = 1): ReopenBasis => ({
  messageIdHeader: attemptId(attempt),
  states,
});

export const sampleDraft = (changes: Partial<DraftContent> = {}): DraftContent => ({
  accountId: AccountIdSchema.parse('acc_work'),
  to: [{ name: null, email: 'jana@firma.sk' }],
  cc: [],
  bcc: [],
  subject: 'Ponuka',
  body: 'Ahoj Jana',
  inReplyToThreadId: null,
  inReplyToMessageId: null,
  attachments: [],
  ...changes,
});

export const newEntry = (
  id: string,
  changes: Partial<NewJournaledSend> = {},
): NewJournaledSend => ({
  id,
  state: 'pending',
  draft: sampleDraft(),
  recipientText: '',
  subject: 'Ponuka',
  messageIdHeader: attemptId(1),
  earlierUncertain: [],
  uncertainSeen: false,
  thread: null,
  replied: null,
  error: null,
  ...changes,
});

export const replyEntry = (id: string, threadKey: string, attempt = 1): NewJournaledSend =>
  newEntry(id, {
    messageIdHeader: attemptId(attempt),
    thread: { threadId: threadIdOf(threadKey), origin: 'mail' },
    replied: { threadId: threadIdOf(threadKey), remindAt: null, actedAfter: false },
  });

export const journalOn = (
  folder: NodeJournalFolder,
  owner = 'process-a',
  log: (line: string) => void = () => undefined,
): SendJournal => new SendJournal(new VersionedJournalFiles(folder), owner, () => FIXED_NOW, log);

export const storedEntry = (id: string, changes: Partial<JournaledSend> = {}): JournaledSend => ({
  ...newEntry(id),
  owner: 'earlier-process',
  updatedAt: FIXED_NOW.toISOString(),
  ...changes,
});
