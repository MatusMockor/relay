import { ProviderError } from '@relay/engine';
import { type ImapIdentityRow, ImapIdentityRowSchema } from '@relay/shared/domain';
import { firstMessageId } from '../parser/message-ids';

export interface LiveIdentity {
  readonly emailId: string | null;
  readonly messageId: string | null;
}

const toIdentity = (row: ImapIdentityRow): LiveIdentity => ({
  emailId: row.emailId === undefined || row.emailId === '' ? null : row.emailId,
  messageId: firstMessageId(row.envelope?.messageId),
});

const mergedField = (known: string | null, next: string | null): string | null => {
  if (known !== null && next !== null && known !== next) {
    throw new ProviderError('IMAP fetch returned conflicting identities for one UID');
  }
  return known ?? next;
};

const merged = (known: LiveIdentity | undefined, next: LiveIdentity): LiveIdentity => ({
  emailId: mergedField(known?.emailId ?? null, next.emailId),
  messageId: mergedField(known?.messageId ?? null, next.messageId),
});

export const identitiesByUid = (
  rows: readonly unknown[],
  requested: ReadonlySet<number>,
): Map<number, LiveIdentity> => {
  const identities = new Map<number, LiveIdentity>();
  for (const row of rows) {
    const parsed = ImapIdentityRowSchema.safeParse(row);
    if (!parsed.success || !requested.has(parsed.data.uid)) {
      throw new ProviderError('IMAP fetch returned an invalid or unexpected identity row');
    }
    const { uid } = parsed.data;
    identities.set(uid, merged(identities.get(uid), toIdentity(parsed.data)));
  }
  return identities;
};
