import type { AgentWorkResumeOf, AgentWorkStopOf } from '../../work/agent-work-source';
import { LostAnswerError } from './lost-answer-error';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { changed } from './paperclip-work-refusal';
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
  const shown = runIdsOf(stopKey);
  const runs = (await reads.liveRuns(issueId)).filter(({ id }) => shown.has(id));
  if (runs.length === 0) {
    throw changed('Práca, ktorú si videl, už nebeží a nič sa nezastavilo. Pozri si úlohu znova.');
  }
  for (const { id } of runs) {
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
  if (responsible.kind !== 'known' || responsible.agent.id !== agentId) {
    throw changed('Na úlohe je medzitým iný agent a nikto sa nespustil. Pozri si ju znova.');
  }
  if (responsible.agent.status !== 'paused') {
    throw changed('Agent už nie je pozastavený.');
  }
  await unlessApplied(
    () => writes.resume(agentId),
    async () =>
      (await reads.agents(ref.companyId)).some(
        (agent) => agent.id === agentId && agent.status !== 'paused' && isAvailable(agent),
      ),
  );
};
