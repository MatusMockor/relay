import type { AgentWorkRetryOf } from '../../work/agent-work-source';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { changed, refused } from './paperclip-work-refusal';
import type { PaperclipWakeReceipt } from './paperclip-work-schemas';
import type { PaperclipWorkWrites } from './paperclip-work-writes';
import { readTask } from './task-reader';
import { retryableRunOf } from './task-run';
import type { PaperclipCommand } from './work-delivery';

const ENDED = new Set(['failed', 'timed_out', 'cancelled', 'interrupted']);
const SKIPPED = 'Paperclip nový pokus nespustil. Pozri si úlohu tam.';
const SKIP_REASONS: Readonly<Record<string, string>> = {
  issue_execution_deferred: 'Na úlohe práve pracuje iný beh. Nový pokus môže začať, až keď skončí.',
  execution_reconciliation_required:
    'Nie je isté, čo všetko zlyhaný beh stihol vykonať. Najprv to over v Paperclipe.',
};

export interface RetryDeps {
  readonly reads: PaperclipWorkReads;
  readonly writes: PaperclipWorkWrites;
}

const assertStarted = ({ status, reason }: PaperclipWakeReceipt): void => {
  if (status === 'skipped') {
    throw refused(SKIP_REASONS[reason ?? ''] ?? SKIPPED);
  }
  if (ENDED.has(status)) {
    throw changed('Nový pokus sa medzitým už skončil. Pozri si úlohu znova.');
  }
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
    assertStarted(await writes.retryRun(run.agentId, run.runId));
    return null;
  },
  landed: async () => {
    const runs = await reads.runs(ref.issueId);
    return runs.some(({ retryOfRunId }) => retryOfRunId === retryKey) ? { value: null } : null;
  },
});
