import { type ExpungeTarget, ProviderError } from '@relay/engine';
import { ImapUidSchema } from '@relay/shared/domain';
import type { FetchMessageObject, ImapFlow } from 'imapflow';
import { z } from 'zod';
import { firstMessageId } from '../parser/message-ids';
import { uidSet } from './uid-batches';

export type IdentityClient = Pick<ImapFlow, 'fetchAll'>;

export interface TargetVerdicts {
  readonly matched: readonly number[];
  readonly mismatched: readonly number[];
}

interface LiveIdentity {
  readonly emailId: string | null;
  readonly messageId: string | null;
}

const IdentityRowSchema = z.object({
  uid: ImapUidSchema,
  emailId: z.string().optional(),
  envelope: z.object({ messageId: z.string().optional() }).optional(),
});

const toIdentity = (row: z.infer<typeof IdentityRowSchema>): LiveIdentity => ({
  emailId: row.emailId === undefined || row.emailId === '' ? null : row.emailId,
  messageId: firstMessageId(row.envelope?.messageId),
});

const liveIdentities = (
  rows: readonly FetchMessageObject[],
  present: ReadonlySet<number>,
): Map<number, LiveIdentity> => {
  const identities = new Map<number, LiveIdentity>();
  for (const row of rows) {
    const parsed = IdentityRowSchema.safeParse(row);
    if (!parsed.success || !present.has(parsed.data.uid)) {
      throw new ProviderError('IMAP fetch returned an invalid or unexpected identity row');
    }
    identities.set(parsed.data.uid, toIdentity(parsed.data));
  }
  return identities;
};

const isSameMessage = (target: ExpungeTarget, live: LiveIdentity | undefined): boolean => {
  if (live === undefined) {
    return false;
  }
  if (target.emailId !== null) {
    return live.emailId === target.emailId;
  }
  const expected = firstMessageId(target.messageId ?? undefined);
  return expected !== null && live.messageId === expected;
};

export const verifyTargets = async (
  client: IdentityClient,
  targets: readonly ExpungeTarget[],
  present: readonly number[],
): Promise<TargetVerdicts> => {
  if (present.length === 0) {
    return { matched: [], mismatched: [] };
  }
  const presentSet = new Set(present);
  const rows = await client.fetchAll(uidSet(present), { uid: true, envelope: true }, { uid: true });
  const identities = liveIdentities(rows, presentSet);
  const candidates = targets.filter((target) => presentSet.has(target.uid));
  const matches = candidates.filter((target) => isSameMessage(target, identities.get(target.uid)));
  const matched = new Set(matches.map((target) => target.uid));
  return {
    matched: [...matched].sort((left, right) => left - right),
    mismatched: present.filter((uid) => !matched.has(uid)),
  };
};
