import type { PendingWork } from '../../model/pending-work';
import type { Logger } from '../../ports/logger';
import type { PendingWorkRepository } from '../../ports/pending-work-repository';
import { errorMessage } from '../shared/mail-provider-sessions';
import type { SyncArrivalBatch, SyncArrivalListener } from './sync-arrivals';

export interface ArrivalNotifierDeps {
  readonly arrivals: SyncArrivalListener;
  readonly pendingWork: PendingWorkRepository;
  readonly logger: Logger;
}

export class ArrivalNotifier {
  constructor(private readonly deps: ArrivalNotifierDeps) {}

  async notify(
    batch: SyncArrivalBatch,
    work: readonly PendingWork<'message-effects'>[],
  ): Promise<void> {
    try {
      await this.deps.arrivals.onArrivals(batch);
      await this.deps.pendingWork.remove(work);
    } catch (error) {
      this.deps.logger.warn('Handling new inbox mail failed', {
        accountId: batch.account.id,
        error: errorMessage(error),
      });
    }
  }
}
