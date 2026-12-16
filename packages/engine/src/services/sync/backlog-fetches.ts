import type { MailboxId } from '@relay/shared/domain';
import type { LimitedFetch, RemoteMessageMeta } from '../../model/remote-mail';
import { runInBatch, type UnitOfWork } from '../../ports/unit-of-work';
import type { BacklogFailures } from './backlog-failures';
import { keyOf } from './backlog-plan';
import type { InitialProgress } from './initial-progress';
import { type ChunkFetch, type ChunkReads, fetchChunk } from './initial-chunk';
import type { WindowEntry } from './initial-window';
import type { MailboxPass } from './mailbox-pass';
import type { MessageFetchSteps } from './message-fetch-steps';
import type { SyncContext } from './sync-context';

export const BACKLOG = { publish: false, live: false, holdCalendar: true } as const;
export const BACKLOG_TX_BATCH = 25;

const NOTHING: ChunkFetch = { fetched: new Map(), deferred: [] };

export interface BacklogFetchesDeps {
  readonly steps: MessageFetchSteps;
  readonly reads: ChunkReads;
  readonly unitOfWork: UnitOfWork;
}

export interface BacklogRound {
  readonly context: SyncContext;
  readonly progress: InitialProgress;
  readonly failed: Set<MailboxId>;
  readonly failures: BacklogFailures;
}

export class BacklogFetches {
  constructor(private readonly deps: BacklogFetchesDeps) {}

  inBatch<Result>(work: () => Promise<Result>): Promise<Result> {
    return runInBatch(this.deps.unitOfWork, work);
  }

  fetch(
    context: SyncContext,
    entries: readonly WindowEntry[],
    failed: Set<MailboxId>,
  ): Promise<ChunkFetch> {
    if (entries.length === 0) {
      return Promise.resolve(NOTHING);
    }
    return fetchChunk(context, this.deps.reads, entries, failed);
  }

  async ingest(round: BacklogRound, pass: MailboxPass, item: LimitedFetch): Promise<boolean> {
    const failures = round.failures.of(pass);
    if (item.kind === 'failed') {
      await failures.failed(item.uid, item.reason);
      return false;
    }
    const stored = await this.deps.steps.ingestItem(round.context, pass, item, BACKLOG);
    await failures.success();
    return stored;
  }

  async tryAttach(
    round: BacklogRound,
    entry: WindowEntry,
    meta: RemoteMessageMeta | undefined,
  ): Promise<boolean> {
    if (round.failed.has(entry.pass.mailbox.id) || meta === undefined) {
      return false;
    }
    if (!(await this.deps.steps.tryAttachMeta(round.context, entry.pass, meta, BACKLOG))) {
      return false;
    }
    await round.failures.of(entry.pass).success();
    return true;
  }

  async attachHeld(
    round: BacklogRound,
    entries: readonly WindowEntry[],
    metas: ReadonlyMap<string, RemoteMessageMeta>,
    attached: Set<string>,
  ): Promise<ChunkFetch> {
    const unattached: WindowEntry[] = [];
    for (const entry of entries) {
      if (round.failed.has(entry.pass.mailbox.id)) {
        continue;
      }
      if (await this.tryAttach(round, entry, metas.get(keyOf(entry)))) {
        attached.add(keyOf(entry));
        continue;
      }
      unattached.push(entry);
    }
    return this.fetch(round.context, unattached, round.failed);
  }

  async rounds(
    round: BacklogRound,
    deferred: readonly WindowEntry[],
    uncounted: ReadonlySet<WindowEntry>,
  ): Promise<Set<string>> {
    const storedKeys = new Set<string>();
    let pending = deferred;
    while (pending.length > 0) {
      const { fetched, deferred: later } = await this.fetch(round.context, pending, round.failed);
      const waiting = new Set(later.map(keyOf));
      const ready = pending.filter((candidate) => !waiting.has(keyOf(candidate)));
      await this.settleLocalBatches(
        ready,
        (entry) => fetched.get(keyOf(entry)),
        async (entry) => {
          if (await this.settleEntry(round, entry, fetched.get(keyOf(entry)), uncounted)) {
            storedKeys.add(keyOf(entry));
          }
        },
      );
      await this.deps.steps.flush(round.context);
      pending = later;
    }
    return storedKeys;
  }

  async settleLocalBatches(
    entries: readonly WindowEntry[],
    itemOf: (entry: WindowEntry) => LimitedFetch | undefined,
    settleOne: (entry: WindowEntry) => Promise<void>,
  ): Promise<void> {
    let batch: WindowEntry[] = [];
    const flushBatch = async (): Promise<void> => {
      if (batch.length === 0) {
        return;
      }
      const current = batch;
      batch = [];
      await this.inBatch(async () => {
        for (const entry of current) {
          await settleOne(entry);
        }
      });
    };
    for (const entry of entries) {
      if (itemOf(entry)?.kind === 'summary') {
        await flushBatch();
        await settleOne(entry);
        continue;
      }
      batch.push(entry);
      if (batch.length >= BACKLOG_TX_BATCH) {
        await flushBatch();
      }
    }
    await flushBatch();
  }

  async settleEntry(
    round: BacklogRound,
    entry: WindowEntry,
    item: LimitedFetch | undefined,
    uncounted: ReadonlySet<WindowEntry>,
  ): Promise<boolean> {
    const mailboxId = entry.pass.mailbox.id;
    if (round.failed.has(mailboxId)) {
      return false;
    }
    const stored = item !== undefined && (await this.ingest(round, entry.pass, item));
    if (!uncounted.has(entry)) {
      round.progress.advance(mailboxId);
    }
    return stored;
  }
}
