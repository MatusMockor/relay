import type { MailboxId } from '@relay/shared/domain';
import type { LimitedFetch, SourceFetchLimit } from '../../model/remote-mail';
import type { Logger } from '../../ports/logger';
import type { WindowEntry } from './initial-window';
import { fetchedUid, type RemoteMessageSource } from './remote-message-source';
import type { SyncContext } from './sync-context';
import { skipOnUidValidityChange } from './uid-validity-guard';

export const entryKey = (mailboxId: MailboxId, uid: number): string =>
  `${mailboxId}:${String(uid)}`;

export const isStorable = (item: LimitedFetch): boolean => item.kind !== 'failed';

export const storableKeys = (fetched: ReadonlyMap<string, LimitedFetch>): Set<string> =>
  new Set([...fetched].filter(([, item]) => isStorable(item)).map(([key]) => key));

export interface ChunkReads {
  readonly logger: Logger;
  readonly source: RemoteMessageSource;
  readonly limit: SourceFetchLimit | null;
}

export interface ChunkFetch {
  readonly fetched: Map<string, LimitedFetch>;
  readonly deferred: readonly WindowEntry[];
}

class SourceBudget {
  private used = 0;

  constructor(private readonly limit: SourceFetchLimit | null) {}

  full(): boolean {
    return this.limit !== null && this.used >= this.limit.maxBatchBytes;
  }

  take(item: LimitedFetch): boolean {
    if (this.limit === null || item.kind !== 'source') {
      return true;
    }
    const bytes = item.message.source.byteLength;
    if (this.used > 0 && this.used + bytes > this.limit.maxBatchBytes) {
      return false;
    }
    this.used += bytes;
    return true;
  }
}

interface Taken {
  readonly items: LimitedFetch[];
  readonly stopped: boolean;
}

const takeWithin = async (
  items: AsyncIterable<LimitedFetch>,
  budget: SourceBudget,
): Promise<Taken> => {
  const taken: LimitedFetch[] = [];
  for await (const item of items) {
    if (!budget.take(item)) {
      return { items: taken, stopped: true };
    }
    taken.push(item);
  }
  return { items: taken, stopped: false };
};

export const byMailbox = (chunk: readonly WindowEntry[]): Map<MailboxId, WindowEntry[]> => {
  const grouped = new Map<MailboxId, WindowEntry[]>();
  chunk.forEach((entry) => {
    const id = entry.pass.mailbox.id;
    const entries = grouped.get(id);
    if (entries === undefined) {
      grouped.set(id, [entry]);
      return;
    }
    entries.push(entry);
  });
  return grouped;
};

export const fetchChunk = async (
  context: SyncContext,
  reads: ChunkReads,
  chunk: readonly WindowEntry[],
  failed: Set<MailboxId>,
): Promise<ChunkFetch> => {
  const fetched = new Map<string, LimitedFetch>();
  const deferred: WindowEntry[] = [];
  const budget = new SourceBudget(reads.limit);
  for (const [mailboxId, entries] of byMailbox(chunk)) {
    const first = entries[0];
    if (first === undefined || failed.has(mailboxId)) {
      continue;
    }
    if (budget.full()) {
      deferred.push(...entries);
      continue;
    }
    const { mailbox, status } = first.pass;
    const uids = entries.map((entry) => entry.uid);
    const taken = await skipOnUidValidityChange(reads.logger, context, mailbox, () =>
      takeWithin(
        reads.source.uids(context.provider, mailbox.path, status.uidValidity, uids),
        budget,
      ),
    );
    if (taken === null) {
      failed.add(mailboxId);
      continue;
    }
    taken.items.forEach((item) => fetched.set(entryKey(mailboxId, fetchedUid(item)), item));
    if (taken.stopped) {
      deferred.push(...entries.filter((entry) => !fetched.has(entryKey(mailboxId, entry.uid))));
    }
  }
  return { fetched, deferred };
};
