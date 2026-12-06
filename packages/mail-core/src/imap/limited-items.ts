import {
  errorMessage,
  fetchedUid,
  type LimitedFailureScope,
  type LimitedFetch,
  type RemoteMessageSummary,
  type SourceFetchLimit,
} from '@relay/engine';
import { failsWholeRead } from './account-failures';
import type { ImapConnection } from './imap-connection';
import { fetchLimitedSummaries, fetchSourceGroup } from './limited-reads';
import type { SourceOutcome } from './limited-source';
import { chunk, sortedUids } from './uid-batches';

const SUMMARY_GROUP_SIZE = 100;

export interface LimitedTarget {
  readonly connection: ImapConnection;
  readonly path: string;
  readonly uidValidity: bigint;
}

export const settledOrFailure = <Result>(
  work: Promise<Result>,
): Promise<{ readonly value: Result } | { readonly failure: string }> =>
  work.then(
    (value) => ({ value }),
    (error: unknown) => {
      if (failsWholeRead(error)) {
        throw error;
      }
      return { failure: errorMessage(error) };
    },
  );

export const failedItems = (
  uids: readonly number[],
  reason: string,
  scope: LimitedFailureScope,
): LimitedFetch[] => uids.map((uid) => ({ kind: 'failed', uid, reason, scope }));

const missingSummary = (uid: number): LimitedFetch => ({
  kind: 'failed',
  uid,
  reason: `IMAP summary of UID ${String(uid)} was not returned complete`,
  scope: 'message',
});

const summaryOf = (uid: number, summary: RemoteMessageSummary | undefined): LimitedFetch =>
  summary === undefined ? missingSummary(uid) : { kind: 'summary', summary };

const reconciled = (
  uids: readonly number[],
  summaries: readonly RemoteMessageSummary[],
): LimitedFetch[] => {
  const byUid = new Map(summaries.map((summary) => [summary.uid, summary]));
  return sortedUids(uids).map((uid) => summaryOf(uid, byUid.get(uid)));
};

const summaryGroup = async (
  target: LimitedTarget,
  uids: readonly number[],
): Promise<LimitedFetch[]> => {
  const { connection, path, uidValidity } = target;
  const read = await settledOrFailure(fetchLimitedSummaries(connection, path, uidValidity, uids));
  if ('value' in read) {
    return reconciled(uids, read.value);
  }
  if (uids.length === 1) {
    return failedItems(uids, read.failure, 'message');
  }
  const singles: LimitedFetch[] = [];
  for (const uid of uids) {
    singles.push(...(await summaryGroup(target, [uid])));
  }
  return singles;
};

export const summaryItems = async (
  target: LimitedTarget,
  uids: readonly number[],
): Promise<LimitedFetch[]> => {
  const items: LimitedFetch[] = [];
  for (const group of chunk(sortedUids(uids), SUMMARY_GROUP_SIZE)) {
    items.push(...(await summaryGroup(target, group)));
  }
  return items;
};

export const mergeByUid = (
  left: readonly LimitedFetch[],
  right: readonly LimitedFetch[],
): LimitedFetch[] => [...left, ...right].sort((a, b) => fetchedUid(a) - fetchedUid(b));

const demoted = (uids: readonly number[], outcomes: readonly SourceOutcome[]): number[] => {
  const sourced = new Set(
    outcomes.flatMap((outcome) => (outcome.kind === 'source' ? [outcome.message.uid] : [])),
  );
  return uids.filter((uid) => !sourced.has(uid));
};

const sources = (outcomes: readonly SourceOutcome[]): LimitedFetch[] =>
  outcomes.flatMap((outcome) =>
    outcome.kind === 'source' ? [{ kind: 'source', message: outcome.message }] : [],
  );

export const sourceItems = async (
  target: LimitedTarget,
  uids: readonly number[],
  limit: SourceFetchLimit,
): Promise<LimitedFetch[]> => {
  const { connection, path, uidValidity } = target;
  const read = await settledOrFailure(fetchSourceGroup(connection, path, uidValidity, uids, limit));
  if ('failure' in read) {
    return summaryItems(target, uids);
  }
  return mergeByUid(sources(read.value), await summaryItems(target, demoted(uids, read.value)));
};
