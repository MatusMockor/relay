import {
  type ExpungeResult,
  type ExpungeTarget,
  ExpungeUnsupportedError,
  ProviderError,
  UidValidityChangedError,
} from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { hasCapability } from './imap-capabilities';
import { requireAccepted } from './imap-results';
import { verifyTargets } from './expunge-identities';
import { presentAmong, searchAmong } from './scoped-search';
import { uidExpunge } from './uid-expunge';
import { sortedUids, uidSet } from './uid-batches';

export interface ExpungeScope {
  readonly path: string;
  readonly uidValidity: bigint;
}

const DELETED = ['\\Deleted'];

const requireSelection = (client: ImapFlow, scope: ExpungeScope): void => {
  const live = client.mailbox === false ? null : client.mailbox;
  if (live !== null && live.uidValidity === scope.uidValidity) {
    return;
  }
  const current = live === null ? 0 : Number(live.uidValidity);
  throw new UidValidityChangedError(scope.path, Number(scope.uidValidity), current);
};

const unflag = async (client: ImapFlow, uids: readonly number[]): Promise<void> => {
  if (uids.length === 0) {
    return;
  }
  await client.messageFlagsRemove(uidSet(uids), DELETED, { uid: true }).catch(() => false);
};

const flag = async (client: ImapFlow, scope: ExpungeScope, uids: readonly number[]) => {
  if (uids.length === 0) {
    return;
  }
  requireSelection(client, scope);
  requireAccepted(
    'store flags',
    await client.messageFlagsAdd(uidSet(uids), DELETED, { uid: true }),
  );
};

const expungeMatched = async (
  client: ImapFlow,
  scope: ExpungeScope,
  matched: readonly number[],
): Promise<number[]> => {
  if (matched.length === 0) {
    return [];
  }
  const preflagged = new Set(await searchAmong(client, matched, { deleted: true }));
  const flagging = matched.filter((uid) => !preflagged.has(uid));
  await flag(client, scope, flagging);
  requireSelection(client, scope);
  const failure = await uidExpunge(client, uidSet(matched)).then(
    () => null,
    (error: unknown) => error ?? new Error('rejected'),
  );
  if (failure !== null) {
    await unflag(client, flagging);
    throw new ProviderError('IMAP UID EXPUNGE was rejected by the server', { cause: failure });
  }
  const remaining = await presentAmong(client, matched);
  await unflag(
    client,
    flagging.filter((uid) => remaining.includes(uid)),
  );
  return remaining;
};

export const expungeOnClient = async (
  client: ImapFlow,
  scope: ExpungeScope,
  targets: readonly ExpungeTarget[],
): Promise<ExpungeResult> => {
  if (!hasCapability(client, 'UIDPLUS')) {
    throw new ExpungeUnsupportedError(scope.path);
  }
  const uids = targets.map((target) => target.uid);
  const searched = await searchAmong(client, uids);
  const { present, matched, mismatched } = await verifyTargets(client, targets, searched);
  const remaining = await expungeMatched(client, scope, matched);
  const presentSet = new Set(present);
  return {
    expunged: matched.filter((uid) => !remaining.includes(uid)),
    absent: sortedUids(uids).filter((uid) => !presentSet.has(uid)),
    mismatched,
    remaining,
  };
};
