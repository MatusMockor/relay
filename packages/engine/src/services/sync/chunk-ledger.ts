import type { LimitedFetch, RemoteMessageMeta } from '../../model/remote-mail';
import type { BacklogFetches, BacklogRound } from './backlog-fetches';
import { keyOf } from './backlog-plan';
import type { ChunkFetch } from './initial-chunk';
import type { WindowEntry } from './initial-window';

export class ChunkLedger {
  readonly attached = new Set<string>();
  readonly deferredAttach = new Set<string>();
  private readonly stored = new Set<string>();
  private readonly later = new Set<string>();
  private readonly fetched = new Map<string, LimitedFetch>();

  constructor(
    private readonly fetches: BacklogFetches,
    private readonly round: BacklogRound,
    private readonly uncounted: ReadonlySet<WindowEntry>,
    private readonly metas: ReadonlyMap<string, RemoteMessageMeta>,
  ) {}

  absorb(result: ChunkFetch): void {
    result.fetched.forEach((item, key) => this.fetched.set(key, item));
    result.deferred.forEach((entry) => this.later.add(keyOf(entry)));
  }

  waiting(entry: WindowEntry): boolean {
    return this.later.has(keyOf(entry));
  }

  storable(entry: WindowEntry): boolean {
    const item = this.fetched.get(keyOf(entry));
    return this.attached.has(keyOf(entry)) || (item !== undefined && item.kind !== 'failed');
  }

  resolved(entry: WindowEntry): boolean {
    return this.attached.has(keyOf(entry)) || this.stored.has(keyOf(entry));
  }

  async settle(
    entries: readonly WindowEntry[],
    missed: (entry: WindowEntry) => void,
  ): Promise<void> {
    const fallback: WindowEntry[] = [];
    await this.fetches.settleLocalBatches(
      entries,
      (entry) => this.fetched.get(keyOf(entry)),
      async (entry) => {
        if (this.attached.has(keyOf(entry))) {
          this.advance(entry);
          return;
        }
        if (this.deferredAttach.has(keyOf(entry))) {
          await this.attachDeferred(entry, fallback);
          return;
        }
        if (!this.waiting(entry)) {
          await this.store(entry, missed);
        }
      },
    );
    if (fallback.length === 0) {
      return;
    }
    this.absorb(await this.fetches.fetch(this.round.context, fallback, this.round.failed));
    const ready = fallback.filter((candidate) => !this.waiting(candidate));
    await this.fetches.settleLocalBatches(
      ready,
      (entry) => this.fetched.get(keyOf(entry)),
      (entry) => this.store(entry, missed),
    );
  }

  private advance(entry: WindowEntry): void {
    const mailboxId = entry.pass.mailbox.id;
    if (this.round.failed.has(mailboxId) || this.uncounted.has(entry)) {
      return;
    }
    this.round.progress.advance(mailboxId);
  }

  private async attachDeferred(entry: WindowEntry, fallback: WindowEntry[]): Promise<void> {
    const key = keyOf(entry);
    if (!(await this.fetches.tryAttach(this.round, entry, this.metas.get(key)))) {
      fallback.push(entry);
      return;
    }
    this.attached.add(key);
    if (!this.uncounted.has(entry)) {
      this.round.progress.advance(entry.pass.mailbox.id);
    }
  }

  private async store(entry: WindowEntry, missed: (entry: WindowEntry) => void): Promise<void> {
    const key = keyOf(entry);
    const item = this.fetched.get(key);
    if (!(await this.fetches.settleEntry(this.round, entry, item, this.uncounted))) {
      missed(entry);
      return;
    }
    this.stored.add(key);
  }
}
