import {
  AccountIdSchema,
  type AccountId,
  type Draft,
  type DraftContent,
  ThreadIdSchema,
} from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../emoji/stored-value';

const RETURNED_KEY = 'relay.mail.returned';
const RETURNED_MAX = 5;

const ReturnedSendSchema = z.object({
  accountId: AccountIdSchema,
  draftId: z.string().nullable(),
  subject: z.string(),
  inReplyToThreadId: ThreadIdSchema.nullable(),
});

export type ReturnedSend = Readonly<z.infer<typeof ReturnedSendSchema>>;

const read = (): readonly ReturnedSend[] =>
  readStored(RETURNED_KEY, z.array(ReturnedSendSchema), []);

const isSame = (left: ReturnedSend, right: ReturnedSend): boolean =>
  left.accountId === right.accountId &&
  left.draftId === right.draftId &&
  left.subject === right.subject &&
  left.inReplyToThreadId === right.inReplyToThreadId;

export const returnedSendOf = (
  { accountId, subject, inReplyToThreadId }: DraftContent,
  draftId: string | null,
): ReturnedSend => ({ accountId, draftId, subject, inReplyToThreadId });

export const rememberReturned = (send: ReturnedSend): void => {
  writeStored(RETURNED_KEY, [...read(), send].slice(-RETURNED_MAX));
};

export const forgetReturned = (send: ReturnedSend): void => {
  const stored = read();
  const index = stored.findIndex((item) => isSame(item, send));
  if (index >= 0) {
    writeStored(RETURNED_KEY, stored.toSpliced(index, 1));
  }
};

export const takeReturned = (accountIds: ReadonlySet<AccountId>): readonly ReturnedSend[] => {
  const stored = read();
  const taken = stored.filter(({ accountId }) => accountIds.has(accountId));
  if (taken.length > 0) {
    writeStored(
      RETURNED_KEY,
      stored.filter(({ accountId }) => !accountIds.has(accountId)),
    );
  }
  return taken;
};

const isDraftOf = (send: ReturnedSend, draft: Draft): boolean =>
  send.draftId === null
    ? draft.accountId === send.accountId &&
      draft.subject === send.subject &&
      draft.inReplyToThreadId === send.inReplyToThreadId
    : draft.id === send.draftId;

export interface ReturnedDraft {
  readonly send: ReturnedSend;
  readonly draft: Draft | null;
}

export const matchReturned = (
  sends: readonly ReturnedSend[],
  drafts: readonly Draft[],
): readonly ReturnedDraft[] => {
  const left = [...drafts].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return sends.map((send) => {
    const index = left.findIndex((draft) => isDraftOf(send, draft));
    const [draft = null] = index < 0 ? [] : left.splice(index, 1);
    return { send, draft };
  });
};
