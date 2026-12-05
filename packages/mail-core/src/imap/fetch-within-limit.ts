import {
  fetchedUid,
  type LimitedFetch,
  type RemoteSelection,
  type SourceFetchLimit,
} from '@relay/engine';
import { type PendingUids, pendingUids } from './fetch-since';
import type { ImapConnection } from './imap-connection';
import { probeSizes } from './limited-reads';
import {
  type LimitedTarget,
  mergeByUid,
  settledOrFailure,
  sourceItems,
  summaryItems,
} from './limited-items';
import { sourceBatches } from './source-batches';
import { chunk, sortedUids } from './uid-batches';

const selectedUids = (
  connection: ImapConnection,
  path: string,
  selection: RemoteSelection,
): Promise<PendingUids> => {
  if (selection.kind === 'since') {
    return pendingUids(connection, path, selection.cursor);
  }
  return Promise.resolve({
    uidValidity: BigInt(selection.uidValidity),
    uids: sortedUids(selection.uids),
  });
};

const failedItems = (uids: readonly number[], reason: string): LimitedFetch[] =>
  uids.map((uid) => ({ kind: 'failed', uid, reason }));

class UidQueue {
  private next = 0;

  constructor(private readonly items: readonly LimitedFetch[]) {}

  through(uid: number): LimitedFetch[] {
    const start = this.next;
    while (this.next < this.items.length && uidOf(this.items[this.next]) <= uid) {
      this.next += 1;
    }
    return this.items.slice(start, this.next);
  }

  rest(): LimitedFetch[] {
    return this.items.slice(this.next);
  }
}

const uidOf = (item: LimitedFetch | undefined): number =>
  item === undefined ? Number.POSITIVE_INFINITY : fetchedUid(item);

async function* limitedBatch(
  target: LimitedTarget,
  uids: readonly number[],
  limit: SourceFetchLimit,
): AsyncIterable<LimitedFetch> {
  const { connection, path, uidValidity } = target;
  const probe = await settledOrFailure(probeSizes(connection, path, uidValidity, uids));
  if ('failure' in probe) {
    yield* failedItems(uids, probe.failure);
    return;
  }
  const large = probe.value.filter((entry) => entry.size > limit.maxSourceBytes);
  const small = probe.value.filter((entry) => entry.size <= limit.maxSourceBytes);
  const summaries = new UidQueue(
    await summaryItems(
      target,
      large.map((entry) => entry.uid),
    ),
  );
  for (const group of sourceBatches(small, limit.maxBatchBytes)) {
    const items = await sourceItems(target, group, limit);
    yield* mergeByUid(summaries.through(group.at(-1) ?? 0), items);
  }
  yield* summaries.rest();
}

export async function* fetchWithinLimit(
  connection: ImapConnection,
  path: string,
  selection: RemoteSelection,
  limit: SourceFetchLimit,
  batchSize: number,
): AsyncIterable<LimitedFetch> {
  const pending = await selectedUids(connection, path, selection);
  const target = { connection, path, uidValidity: pending.uidValidity };
  for (const batch of chunk(pending.uids, batchSize)) {
    yield* limitedBatch(target, batch, limit);
  }
}
