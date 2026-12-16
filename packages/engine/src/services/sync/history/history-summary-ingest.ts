import type { Logger } from '../../../ports/logger';
import { runInBatch, type UnitOfWork } from '../../../ports/unit-of-work';
import { chunked } from '../../shared/chunked';
import type { MessageIngestor } from '../message-ingestor';
import type { SyncContext } from '../sync-context';
import { skipOnUidValidityChange } from '../uid-validity-guard';
import type { HistoryTarget } from './history-mailboxes';

const DEFAULT_HISTORY_TX_BATCH = 25;

const resolveTxBatch = (value: number | undefined): number => {
  if (value === undefined || !Number.isFinite(value) || value < 1) {
    return DEFAULT_HISTORY_TX_BATCH;
  }
  return Math.floor(value);
};

export class HistorySummaryIngest {
  private readonly txBatch: number;

  constructor(
    private readonly ingestor: MessageIngestor,
    private readonly unitOfWork: UnitOfWork,
    private readonly logger: Logger,
    txBatch?: number,
  ) {
    this.txBatch = resolveTxBatch(txBatch);
  }

  async ingest(
    context: SyncContext,
    target: HistoryTarget,
    uids: readonly number[],
  ): Promise<boolean> {
    const { mailbox, state } = target;
    const summaries = await skipOnUidValidityChange(this.logger, context, mailbox, () =>
      context.provider.fetchSummaries(mailbox.path, state.uidValidity, uids),
    );
    if (summaries === null) {
      return false;
    }
    const newestFirst = [...summaries].sort((left, right) => right.uid - left.uid);
    for (const group of chunked(newestFirst, this.txBatch)) {
      await runInBatch(this.unitOfWork, async () => {
        for (const summary of group) {
          const outcome = await this.ingestor.ingestSummary(
            {
              userId: context.userId,
              account: context.account,
              mailbox,
              splits: context.splits,
              journal: context.journal,
              publish: false,
              live: false,
              holdCalendar: false,
            },
            summary,
          );
          if (outcome.kind === 'skipped') {
            this.logger.warn('History backfill skipped a message that could not be parsed', {
              accountId: context.account.id,
              mailboxId: mailbox.id,
              uid: summary.uid,
              error: outcome.reason,
            });
          }
        }
      });
    }
    return true;
  }
}
