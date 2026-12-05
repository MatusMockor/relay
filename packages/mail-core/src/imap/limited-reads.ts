import type { RemoteMessageSummary, SourceFetchLimit } from '@relay/engine';
import type { FetchQueryObject } from 'imapflow';
import {
  budgetedFetch,
  fetchedBytes,
  SOURCE_SLACK_BYTES,
  SUMMARY_BYTES_PER_MESSAGE,
} from './budgeted-fetch';
import { requireSameUidValidity } from './fetch-batch';
import { fetchSummaryBatch, type SummaryReads } from './fetch-summaries';
import { labelReadingOf } from './gmail-labels';
import type { ImapConnection } from './imap-connection';
import { limitedSource, type SourceOutcome } from './limited-source';
import { fullMessageQuery } from './raw-message';
import type { UidSize } from './source-batches';
import { uidSet } from './uid-batches';

export const LIMITED_READ = { operation: 'fetch within limit', retryOnDisconnect: false } as const;

const PROBE_QUERY: FetchQueryObject = { uid: true, size: true };

const byUid = <Item extends { readonly uid: number }>(left: Item, right: Item): number =>
  left.uid - right.uid;

const LIMITED_SUMMARIES: SummaryReads = {
  run: LIMITED_READ,
  fetch: (client, uids, query) =>
    budgetedFetch(
      client,
      uidSet(uids),
      query,
      SUMMARY_BYTES_PER_MESSAGE * uids.length,
      fetchedBytes,
    ),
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
    const fetched = await budgetedFetch(client, uidSet(uids), PROBE_QUERY, budget, fetchedBytes);
    const wanted = new Set(uids);
    return fetched
      .filter((message) => wanted.has(message.uid))
      .map((message) => ({ uid: message.uid, size: message.size ?? 0 }))
      .sort(byUid);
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
    const fetched = await budgetedFetch(client, uidSet(uids), query, budget, fetchedBytes);
    const reading = labelReadingOf(client);
    const wanted = new Set(uids);
    return fetched
      .filter((message) => wanted.has(message.uid))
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
