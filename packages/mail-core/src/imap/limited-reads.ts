import type { RemoteMessageSummary, SourceFetchLimit } from '@relay/engine';
import type { FetchQueryObject } from 'imapflow';
import { budgetedFetch, SOURCE_SLACK_BYTES, SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import { requireSameUidValidity } from './fetch-batch';
import { fetchSummaryBatch, type SummaryReads } from './fetch-summaries';
import { labelReadingOf } from './gmail-labels';
import { completeLimitedSummary } from './limited-summary-schema';
import type { ImapConnection } from './imap-connection';
import { limitedSource, type SourceOutcome } from './limited-source';
import { fullMessageQuery } from './raw-message';
import type { UidSize } from './source-batches';

export const LIMITED_READ = { operation: 'fetch within limit', retryOnDisconnect: false } as const;

const PROBE_QUERY: FetchQueryObject = { uid: true, size: true };

const byUid = <Item extends { readonly uid: number }>(left: Item, right: Item): number =>
  left.uid - right.uid;

const LIMITED_SUMMARIES: SummaryReads = {
  run: LIMITED_READ,
  fetch: (client, uids, query, accepts) =>
    budgetedFetch(client, uids, query, SUMMARY_BYTES_PER_MESSAGE * uids.length, accepts),
  accepts: completeLimitedSummary,
};

export const probeSizes = (
  connection: ImapConnection,
  path: string,
  uidValidity: bigint,
  uids: readonly number[],
): Promise<UidSize[]> =>
  connection.withMailbox(path, LIMITED_READ, async (client, mailbox) => {
    requireSameUidValidity(path, uidValidity, mailbox);
    const budget = SUMMARY_BYTES_PER_MESSAGE * uids.length;
    const fetched = await budgetedFetch(client, uids, PROBE_QUERY, budget);
    return fetched.map((message) => ({ uid: message.uid, size: message.size ?? 0 })).sort(byUid);
  });

export const fetchSourceGroup = (
  connection: ImapConnection,
  path: string,
  uidValidity: bigint,
  uids: readonly number[],
  limit: SourceFetchLimit,
): Promise<SourceOutcome[]> =>
  connection.withMailbox(path, LIMITED_READ, async (client, mailbox) => {
    requireSameUidValidity(path, uidValidity, mailbox);
    const query = fullMessageQuery({ maxSourceBytes: limit.maxSourceBytes });
    const budget = limit.maxBatchBytes + SOURCE_SLACK_BYTES;
    const fetched = await budgetedFetch(client, uids, query, budget);
    const reading = labelReadingOf(client);
    return fetched
      .sort(byUid)
      .map((message) => limitedSource(path, message, reading, limit.maxSourceBytes));
  });

export const fetchLimitedSummaries = (
  connection: ImapConnection,
  path: string,
  uidValidity: bigint,
  uids: readonly number[],
): Promise<RemoteMessageSummary[]> =>
  fetchSummaryBatch(connection, path, uidValidity, [...uids], LIMITED_SUMMARIES);
