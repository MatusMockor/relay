import type { PaperclipWorkRef } from '@relay/shared/domain';
import { LostAnswerError } from './lost-answer-error';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { refused } from './paperclip-work-refusal';
import type { PaperclipWorkWrites } from './paperclip-work-writes';
import { isAvailable, responsibleAgentOf } from './responsible-agent';
import { readTask } from './task-reader';

const unlessApplied = async (
  write: () => Promise<void>,
  isApplied: () => Promise<boolean>,
): Promise<void> => {
  try {
    await write();
  } catch (error) {
    if (!(error instanceof LostAnswerError) || !(await isApplied().catch(() => false))) {
      throw error;
    }
  }
};

export const stopTask = async (
  { issueId }: PaperclipWorkRef,
  reads: PaperclipWorkReads,
  writes: PaperclipWorkWrites,
): Promise<void> => {
  const runs = await reads.liveRuns(issueId);
  if (runs.length === 0) {
    throw refused('Na úlohe teraz nikto nepracuje.');
  }
  for (const { id } of runs) {
    await unlessApplied(
      () => writes.cancelRun(id),
      async () => (await reads.liveRuns(issueId)).every((run) => run.id !== id),
    );
  }
};

export const resumeTaskAgent = async (
  ref: PaperclipWorkRef,
  reads: PaperclipWorkReads,
  writes: PaperclipWorkWrites,
): Promise<void> => {
  const responsible = responsibleAgentOf(await readTask(reads, ref));
  if (responsible.kind !== 'known') {
    throw refused('Nie je jasné, ktorý agent má pokračovať. Spusti ho v Paperclipe.');
  }
  const { id, status } = responsible.agent;
  if (status !== 'paused') {
    throw refused('Agent nie je pozastavený.');
  }
  await unlessApplied(
    () => writes.resume(id),
    async () =>
      (await reads.agents(ref.companyId)).some(
        (agent) => agent.id === id && agent.status !== 'paused' && isAvailable(agent),
      ),
  );
};
