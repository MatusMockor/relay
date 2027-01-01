import { changedWork } from '../../work/agent-work-error';
import type { AgentWorkResumeOf, AgentWorkStopOf } from '../../work/agent-work-source';
import { LostAnswerError } from './lost-answer-error';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { refused } from './paperclip-work-refusal';
import type { PaperclipWorkWrites } from './paperclip-work-writes';
import { isAvailable, responsibleAgentOf } from './responsible-agent';
import { runIdsOf } from './stop-key';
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
  { ref: { issueId }, stopKey }: AgentWorkStopOf<'paperclip'>,
  reads: PaperclipWorkReads,
  writes: PaperclipWorkWrites,
): Promise<void> => {
  const runs = await reads.liveRuns(issueId);
  if (runs.length === 0) {
    throw refused('Na úlohe teraz nikto nepracuje.');
  }
  const asked = runIdsOf(stopKey);
  const shown = runs.filter(({ id }) => asked.has(id));
  if (shown.length === 0) {
    throw changedWork();
  }
  for (const { id } of shown) {
    await unlessApplied(
      () => writes.cancelRun(id),
      async () => (await reads.liveRuns(issueId)).every((run) => run.id !== id),
    );
  }
};

export const resumeTaskAgent = async (
  { ref, agentId }: AgentWorkResumeOf<'paperclip'>,
  reads: PaperclipWorkReads,
  writes: PaperclipWorkWrites,
): Promise<void> => {
  const responsible = responsibleAgentOf(await readTask(reads, ref));
  if (responsible.kind !== 'known') {
    throw refused('Nie je jasné, ktorý agent má pokračovať. Spusti ho v Paperclipe.');
  }
  const { id, status } = responsible.agent;
  if (id !== agentId) {
    throw changedWork();
  }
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
