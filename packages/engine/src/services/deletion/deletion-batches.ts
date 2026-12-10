import { UidValidityChangedError } from '../../errors';
import { MAX_EXPUNGE_TARGETS } from '../../model/remote-expunge';
import type { MailProvider } from '../../ports/mail-provider';
import { chunked } from '../shared/chunked';
import type { DeletionCommit } from './deletion-commit';
import type { DeletionOutcomes } from './deletion-outcomes';
import type { DeletionBatch, DeletionTarget } from './deletion-targets';

interface DeletionChunk {
  readonly batch: DeletionBatch;
  readonly targets: readonly DeletionTarget[];
}

const localIdsOf = (targets: readonly DeletionTarget[], uids?: readonly number[]) => {
  const wanted = uids === undefined ? null : new Set(uids);
  return targets
    .filter((target) => wanted === null || wanted.has(target.uid))
    .flatMap((target) => target.localIds);
};

const runChunk = async (
  provider: MailProvider,
  commit: DeletionCommit | null,
  outcomes: DeletionOutcomes,
  { batch, targets }: DeletionChunk,
): Promise<void> => {
  const result = await provider.expunge(batch.mailbox.path, {
    uidValidity: batch.uidValidity,
    targets: targets.map(({ uid, messageId, emailId }) => ({ uid, messageId, emailId })),
  });
  const removed = [...result.expunged, ...result.absent];
  const removedIds = localIdsOf(targets, removed);
  if (commit !== null) {
    const placements = { mailboxId: batch.mailbox.id, role: batch.mailbox.role, uids: removed };
    outcomes.touch(await commit.remove([placements], removedIds));
  }
  outcomes.mark(removedIds, 'deleted');
  outcomes.mark(localIdsOf(targets, [...result.mismatched, ...result.remaining]), 'kept');
};

const chunksOf = (batches: readonly DeletionBatch[]): DeletionChunk[] =>
  batches.flatMap((batch) =>
    chunked(batch.targets, MAX_EXPUNGE_TARGETS).map((targets) => ({ batch, targets })),
  );

export const runDeletionBatches = async (
  provider: MailProvider,
  commit: DeletionCommit | null,
  outcomes: DeletionOutcomes,
  batches: readonly DeletionBatch[],
): Promise<void> => {
  const chunks = chunksOf(batches);
  for (const [index, chunk] of chunks.entries()) {
    const failure = await runChunk(provider, commit, outcomes, chunk).then(
      () => null,
      (error: unknown) => error ?? new Error('Expunge failed'),
    );
    if (failure instanceof UidValidityChangedError) {
      outcomes.mark(localIdsOf(chunk.targets), 'kept');
      continue;
    }
    if (failure !== null) {
      outcomes.mark(localIdsOf(chunk.targets), 'unknown');
      outcomes.mark(
        chunks.slice(index + 1).flatMap((later) => localIdsOf(later.targets)),
        'kept',
      );
      outcomes.failure = failure;
      return;
    }
  }
};
