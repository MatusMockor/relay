import type { ExpungeTarget } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { firstMessageId } from '../parser/message-ids';
import { identitiesByUid, type LiveIdentity } from './identity-rows';
import { uidSet } from './uid-batches';

export type IdentityClient = Pick<ImapFlow, 'fetchAll'>;

export interface TargetVerdicts {
  readonly present: readonly number[];
  readonly matched: readonly number[];
  readonly mismatched: readonly number[];
}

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

const ascending = (uids: Iterable<number>): number[] =>
  [...uids].sort((left, right) => left - right);

export const verifyTargets = async (
  client: IdentityClient,
  targets: readonly ExpungeTarget[],
  searched: readonly number[],
): Promise<TargetVerdicts> => {
  const requested = new Set(targets.map((target) => target.uid));
  const rows = await client.fetchAll(
    uidSet([...requested]),
    { uid: true, envelope: true },
    { uid: true },
  );
  const identities = identitiesByUid(rows, requested);
  const present = new Set([...searched, ...identities.keys()]);
  const matched = new Set(
    targets
      .filter((target) => present.has(target.uid))
      .filter((target) => isSameMessage(target, identities.get(target.uid)))
      .map((target) => target.uid),
  );
  return {
    present: ascending(present),
    matched: ascending(matched),
    mismatched: ascending([...present].filter((uid) => !matched.has(uid))),
  };
};
