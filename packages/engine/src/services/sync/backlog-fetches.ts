import type { MailboxId } from '@relay/shared/domain';
import type { LimitedFetch, RemoteMessageMeta } from '../../model/remote-mail';
import type { BacklogFailures } from './backlog-failures';
import { keyOf } from './backlog-plan';
import type { InitialProgress } from './initial-progress';
import { type ChunkFetch, type ChunkReads, fetchChunk } from './initial-chunk';
import type { WindowEntry } from './initial-window';
import type { MailboxPass } from './mailbox-pass';
import type { MessageFetchSteps } from './message-fetch-steps';
import type { SyncContext } from './sync-context';

export const BACKLOG = { publish: false, live: false, holdCalendar: true } as const;

const NOTHING: ChunkFetch = { fetched: new Map(), deferred: [] };

export interface BacklogFetchesDeps {
  readonly steps: MessageFetchSteps;
  readonly reads: ChunkReads;
}

export interface BacklogRound {
  readonly context: SyncContext;
  readonly progress: InitialProgress;
  readonly failed: Set<MailboxId>;
  readonly failures: BacklogFailures;
}

export class BacklogFetches {
  constructor(private readonly deps: BacklogFetchesDeps) {}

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

  async ingest(round: BacklogRound, pass: MailboxPass, item: LimitedFetch): Promise<void> {
    await this.deps.steps.ingestFetched(
      round.context,
      pass,
      item,
      BACKLOG,
      round.failures.of(pass),
    );
  }

  async attachHeld(
    context: SyncContext,
    entries: readonly WindowEntry[],
    metas: ReadonlyMap<string, RemoteMessageMeta>,
    attached: Set<string>,
    failed: Set<MailboxId>,
  ): Promise<ChunkFetch> {
    const { steps } = this.deps;
    const unattached: WindowEntry[] = [];
    for (const entry of entries) {
      if (failed.has(entry.pass.mailbox.id)) {
        continue;
      }
      const meta = metas.get(keyOf(entry));
      if (meta !== undefined && (await steps.tryAttachMeta(context, entry.pass, meta, BACKLOG))) {
        attached.add(keyOf(entry));
        continue;
      }
      unattached.push(entry);
    }
    return this.fetch(context, unattached, failed);
  }

  async rounds(
    round: BacklogRound,
    deferred: readonly WindowEntry[],
    uncounted: ReadonlySet<WindowEntry>,
  ): Promise<Set<string>> {
    const fetchedKeys = new Set<string>();
    let pending = deferred;
    while (pending.length > 0) {
      const { fetched, deferred: later } = await this.fetch(round.context, pending, round.failed);
      const waiting = new Set(later.map(keyOf));
      for (const entry of pending.filter((candidate) => !waiting.has(keyOf(candidate)))) {
        const item = fetched.get(keyOf(entry));
        await this.settleEntry(round, entry, item, uncounted);
        if (item !== undefined) {
          fetchedKeys.add(keyOf(entry));
        }
      }
      await this.deps.steps.flush(round.context);
      pending = later;
    }
    return fetchedKeys;
  }

  private async settleEntry(
    round: BacklogRound,
    entry: WindowEntry,
    item: LimitedFetch | undefined,
    uncounted: ReadonlySet<WindowEntry>,
  ): Promise<void> {
    const mailboxId = entry.pass.mailbox.id;
    if (round.failed.has(mailboxId)) {
      return;
    }
    if (item !== undefined) {
      await this.ingest(round, entry.pass, item);
    }
    if (!uncounted.has(entry)) {
      round.progress.advance(mailboxId);
    }
  }
}
