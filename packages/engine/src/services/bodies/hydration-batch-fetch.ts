import { isThrottlingError } from '../../errors/throttling-error';
import type { Clock } from '../../ports/clock';
import type { HydrationCandidate, MessageBodyStore } from '../../ports/message-body-store';
import type { UnitOfWork } from '../../ports/unit-of-work';
import type { SyncContext } from '../sync/sync-context';
import type { HydrationBatch } from './hydration-batches';
import type { HydrationSkips } from './hydration-skips';
import type { HydrationRead, HydrationSource } from './hydration-source';

export interface HydrationProgress {
  hydrated: number;
  bytes: number;
  more: boolean;
}

export interface HydrationBatchFetchDeps {
  readonly store: MessageBodyStore;
  readonly source: HydrationSource;
  readonly skips: HydrationSkips;
  readonly unitOfWork: UnitOfWork;
  readonly clock: Clock;
}

export class HydrationBatchFetch {
  constructor(private readonly deps: HydrationBatchFetchDeps) {}

  async run(context: SyncContext, batch: HydrationBatch, progress: HydrationProgress) {
    const pending = new Map(batch.candidates.map((candidate) => [candidate.uid, candidate]));
    try {
      await this.fetch(context, batch, pending, progress);
    } catch (error) {
      if (isThrottlingError(error)) {
        throw error;
      }
      this.skip(pending);
      throw error;
    }
    this.skip(pending);
  }

  private async fetch(
    context: SyncContext,
    { target, candidates }: HydrationBatch,
    pending: Map<number, HydrationCandidate>,
    progress: HydrationProgress,
  ): Promise<void> {
    if (target === null) {
      return;
    }
    for await (const read of this.deps.source.read(context.provider, target, candidates)) {
      await this.one(context, pending, read, progress);
    }
  }

  private skip(pending: Map<number, HydrationCandidate>): void {
    pending.forEach((candidate) => {
      this.deps.skips.add(candidate.messageId, this.deps.clock.now());
    });
  }

  private async one(
    context: SyncContext,
    pending: Map<number, HydrationCandidate>,
    { candidate, bytes, body }: HydrationRead,
    progress: HydrationProgress,
  ): Promise<void> {
    if (!pending.has(candidate.uid)) {
      return;
    }
    progress.bytes += bytes;
    if (body === null) {
      return;
    }
    pending.delete(candidate.uid);
    if (!(await this.deps.store.saveBody(candidate.messageId, body))) {
      return;
    }
    progress.hydrated += 1;
    await this.deps.unitOfWork.run((repositories) =>
      context.journal.touched(repositories.pendingWork, candidate.threadId),
    );
  }
}
