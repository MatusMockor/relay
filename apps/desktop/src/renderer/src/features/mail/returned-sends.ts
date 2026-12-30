import { AccountIdSchema, type DraftContent, type DraftId, DraftIdSchema } from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../emoji/stored-value';

const RETURNED_KEY = 'relay.mail.returned';

const ReturnedSendSchema = z.object({
  id: z.string().min(1),
  accountId: AccountIdSchema,
  draftId: DraftIdSchema.nullable(),
  subject: z.string(),
  uncertain: z.boolean().default(false),
});

export type ReturnedSend = Readonly<z.infer<typeof ReturnedSendSchema>>;

export const readReturned = (): readonly ReturnedSend[] =>
  readStored(RETURNED_KEY, z.array(ReturnedSendSchema), []);

export const isUncertainDraft = (draftId: string): boolean =>
  readReturned().some((send) => send.uncertain && send.draftId === draftId);

export const returnedSendOf = (
  { accountId, subject }: DraftContent,
  draftId: string | null,
): ReturnedSend => ({
  id: crypto.randomUUID(),
  accountId,
  draftId: draftId as DraftId | null,
  subject,
  uncertain: false,
});

const isSameDraft = (left: ReturnedSend, right: ReturnedSend): boolean =>
  left.draftId !== null && left.draftId === right.draftId;

export const rememberReturned = (send: ReturnedSend): void => {
  const others = readReturned().filter((item) => item.id !== send.id && !isSameDraft(item, send));
  writeStored(RETURNED_KEY, [...others, send]);
};

export const nameReturnedDraft = (id: string, draftId: DraftId): void => {
  const stored = readReturned();
  if (stored.some((item) => item.id === id)) {
    writeStored(
      RETURNED_KEY,
      stored.map((item) => (item.id === id ? { ...item, draftId } : item)),
    );
  }
};

export const forgetReturned = (ids: ReadonlySet<string>): void => {
  const stored = readReturned();
  const left = stored.filter(({ id }) => !ids.has(id));
  if (left.length < stored.length) {
    writeStored(RETURNED_KEY, left);
  }
};
