import {
  fetchedUid,
  type LimitedFetch,
  type SourceFetchLimit,
  UidValidityChangedError,
} from '@relay/engine';
import type { ImapConnection } from './imap-connection';
import { fetchLimitedSummaries, fetchSourceGroup } from './limited-reads';
import type { SourceOutcome } from './limited-source';
import { chunk } from './uid-batches';

const SUMMARY_GROUP_SIZE = 100;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
      if (error instanceof UidValidityChangedError) {
        throw error;
      }
      return { failure: errorMessage(error) };
    },
  );

const failedItems = (uids: readonly number[], reason: string): LimitedFetch[] =>
  uids.map((uid) => ({ kind: 'failed', uid, reason }));

const summaryGroup = async (
  target: LimitedTarget,
  uids: readonly number[],
): Promise<LimitedFetch[]> => {
  const { connection, path, uidValidity } = target;
  const read = await settledOrFailure(fetchLimitedSummaries(connection, path, uidValidity, uids));
  if ('value' in read) {
    return read.value.map((summary) => ({ kind: 'summary', summary }));
  }
  if (uids.length === 1) {
    return failedItems(uids, read.failure);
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
  for (const group of chunk(uids, SUMMARY_GROUP_SIZE)) {
    items.push(...(await summaryGroup(target, group)));
  }
  return items;
};

export const mergeByUid = (
  left: readonly LimitedFetch[],
  right: readonly LimitedFetch[],
): LimitedFetch[] => [...left, ...right].sort((a, b) => fetchedUid(a) - fetchedUid(b));

const demoted = (outcomes: readonly SourceOutcome[]): number[] =>
  outcomes.flatMap((outcome) => (outcome.kind === 'summary' ? [outcome.uid] : []));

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
  return mergeByUid(sources(read.value), await summaryItems(target, demoted(read.value)));
};
