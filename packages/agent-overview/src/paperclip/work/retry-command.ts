import type { AgentWorkRetryOf } from '../../work/agent-work-source';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { changed, refused } from './paperclip-work-refusal';
import type { PaperclipWakeReceipt } from './paperclip-work-schemas';
import type { PaperclipWorkWrites } from './paperclip-work-writes';
import { readTask } from './task-reader';
import { retryableRunOf } from './task-run';
import { UnsettledWriteError } from './unsettled-write-error';
import type { PaperclipCommand } from './work-delivery';

const ENDED = new Set(['failed', 'timed_out', 'cancelled', 'interrupted']);
const HELD = 'execution_reconciliation_required';
const DEFERRED = 'issue_execution_deferred';
const DEFERRED_TEXT =
  'Na úlohe už pracuje iný beh. Paperclip nový pokus odložil a môže ho spustiť neskôr sám.';
const SKIPPED_TEXT = 'Paperclip nový pokus zatiaľ nespustil a nie je isté, či ho spustí neskôr.';
const MERGED_TEXT =
  'Paperclip pripojil pokus k inému behu a nie je isté, či zlyhanú prácu zopakuje.';

export interface RetryDeps {
  readonly reads: PaperclipWorkReads;
  readonly writes: PaperclipWorkWrites;
}

const assertGoing = (status: string): void => {
  if (ENDED.has(status)) {
    throw changed('Nový pokus sa medzitým už skončil. Pozri si úlohu znova.');
  }
};

const assertStarted = (
  { status, reason, retryOfRunId }: PaperclipWakeReceipt,
  failedRunId: string,
): void => {
  if (status === 'skipped' && reason === HELD) {
    throw refused(
      'Nie je isté, čo všetko zlyhaný beh stihol vykonať. Najprv to over v Paperclipe.',
    );
  }
  if (status === 'skipped') {
    throw new UnsettledWriteError(reason === DEFERRED ? DEFERRED_TEXT : SKIPPED_TEXT);
  }
  if (retryOfRunId !== failedRunId) {
    throw new UnsettledWriteError(MERGED_TEXT);
  }
  assertGoing(status);
};

export const retryCommand = (
  { ref, retryKey }: AgentWorkRetryOf<'paperclip'>,
  { reads, writes }: RetryDeps,
): PaperclipCommand<null> => ({
  send: async () => {
    const run = retryableRunOf(await readTask(reads, ref));
    if (run?.runId !== retryKey) {
      throw changed('Úloha sa medzitým zmenila a nový pokus sa nespustil. Pozri si ju znova.');
    }
    assertStarted(await writes.retryRun(run.agentId, run.runId), run.runId);
    return null;
  },
  landed: async () => {
    const attempt = (await reads.runs(ref.issueId)).find(
      ({ retryOfRunId }) => retryOfRunId === retryKey,
    );
    if (attempt === undefined) {
      return null;
    }
    assertGoing(attempt.status);
    return { value: null };
  },
});
