import {
  type ExpungeResult,
  type ExpungeTarget,
  ExpungeUnsupportedError,
  ProviderError,
} from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { type CapabilityClient, hasCapability } from './imap-capabilities';
import { requireAccepted } from './imap-results';
import { type IdentityClient, verifyTargets } from './expunge-identities';
import { searchAmong } from './scoped-search';
import { type SearchClient, sortedUids, uidSet } from './uid-batches';

export type ExpungeClient = CapabilityClient &
  IdentityClient &
  SearchClient &
  Pick<ImapFlow, 'messageFlagsAdd' | 'messageFlagsRemove' | 'messageDelete'>;

const DELETED = ['\\Deleted'];

const unflag = async (client: ExpungeClient, uids: readonly number[]): Promise<void> => {
  if (uids.length === 0) {
    return;
  }
  await client.messageFlagsRemove(uidSet(uids), DELETED, { uid: true }).catch(() => false);
};

const expungeMatched = async (client: ExpungeClient, matched: readonly number[]): Promise<void> => {
  if (matched.length === 0) {
    return;
  }
  const preflagged = new Set(await searchAmong(client, matched, { deleted: true }));
  const flagging = matched.filter((uid) => !preflagged.has(uid));
  if (flagging.length > 0) {
    requireAccepted(
      'store flags',
      await client.messageFlagsAdd(uidSet(flagging), DELETED, { uid: true }),
    );
  }
  const failure = await client.messageDelete(uidSet(matched), { uid: true }).then(
    (expunged) => (expunged ? null : new Error('rejected')),
    (error: unknown) => error,
  );
  if (failure === null) {
    return;
  }
  await unflag(client, flagging);
  throw new ProviderError('IMAP UID EXPUNGE was rejected by the server', { cause: failure });
};

export const expungeOnClient = async (
  client: ExpungeClient,
  path: string,
  targets: readonly ExpungeTarget[],
): Promise<ExpungeResult> => {
  if (!hasCapability(client, 'UIDPLUS')) {
    throw new ExpungeUnsupportedError(path);
  }
  const uids = targets.map((target) => target.uid);
  const present = await searchAmong(client, uids);
  const { matched, mismatched } = await verifyTargets(client, targets, present);
  await expungeMatched(client, matched);
  const remaining = await searchAmong(client, matched);
  const presentSet = new Set(present);
  const remainingSet = new Set(remaining);
  return {
    expunged: matched.filter((uid) => !remainingSet.has(uid)),
    absent: sortedUids(uids).filter((uid) => !presentSet.has(uid)),
    mismatched,
    remaining,
  };
};
